'use client';

import {
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useMemo,
} from 'react';
import type { CollectionMove, Key, ReorderOptions } from '../../core/props.js';
import { DropIndicator } from '../../primitives/index.js';
import { createKeyIndex } from '../../utils/create-key-index.js';
import { readKeyText } from '../../utils/from-collection-key.js';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { isElement } from '../../utils/is-element.js';
import { readMoveStep } from '../../utils/key-chords.js';
import { type MoveWatch, noteMove, toMovePlace, useMoveWatch } from '../../utils/move-status.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import {
  type CollectionDragAndDropOptions,
  type CollectionDropTarget,
  useReorderDragAndDrop,
} from '../../utils/use-reorder-drag-and-drop.js';
import {
  armHandleDrag,
  keepHandleCellDraggable,
  yieldDragToControl,
} from '../drag-handle/drag-handle.js';
import { tableHooks } from './table-hooks.js';
import { isWithinReorderGroup } from './table-reorder-groups.js';
import {
  getRowText,
  indexRowPositions,
  isEffectiveTableMove,
  type TableColumn,
  type TableRow,
} from './table-rows.js';
import { getRowHeaderColumns } from './table-structure.js';

const noRows: readonly never[] = [];

/** Opt-in row reordering (`ReorderOptions`): which rows move and what to do with a move. */
export interface TableReorderOptions<T> extends ReorderOptions<CollectionMove> {
  /** Whether a row can be dragged or moved by keyboard. Defaults to every row. */
  canMove?: ((row: T) => boolean) | undefined;
  /** Allows visible data-row moves inside their leaf group; grouping otherwise suspends moves. */
  grouped?: 'within-group' | undefined;
  /** The image that follows the pointer during a drag, from the dragged rows. */
  renderDragPreview?: ((rows: T[]) => ReactNode) | undefined;
}

export interface TableReorder<T> {
  /** The options the grid hands to `useDragAndDrop`. */
  dragAndDrop: CollectionDragAndDropOptions;
  isMovable: (row: T) => boolean;
  /** What `MoveStatus` announces the Alt+Arrow moves from. */
  moves: MoveWatch;
  /** Handlers for the table root: Alt+ArrowUp/Down moves, and refused drags of fixed rows. */
  rootProps: {
    onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => void;
    onDragStartCapture: (event: DragEvent<HTMLElement>) => void;
    onPointerDownCapture: (event: PointerEvent<HTMLElement>) => void;
  };
}

interface ReorderSnapshot<T> {
  rows: readonly T[];
  /**
   * The top-level rows that may move wherever they are drawn: the caller's, pinned ones aside. A new
   * sort or filter keeps them, so the cells' movability check stays the same function.
   */
  topLevelRows: readonly T[];
  reorder: TableReorderOptions<T> | undefined;
  /** Whether a row is disabled, which keeps it from moving. */
  isRowDisabled: (row: T) => boolean;
  /** The columns shown, whose row headers name a moved row. */
  columns: readonly TableColumn<T>[];
  groupKeys?: ReadonlyMap<Key, Key>;
}

/** The rows indexed once per render, so checking each drop position reads no row list. */
interface RowIndex<T> {
  /** Each row's `id` by its collection key. */
  keys: ReadonlyMap<string, Key>;
  /** Each row by its collection key. */
  rows: ReadonlyMap<string, T>;
  /** Each row's position, by `id`. */
  positions: ReadonlyMap<Key, number>;
}

interface IndexedReorderSnapshot<T> extends ReorderSnapshot<T> {
  index: RowIndex<T>;
}

function indexRows<T extends TableRow>(rows: readonly T[]): RowIndex<T> {
  return {
    keys: createKeyIndex(rows.map((row) => row.id)),
    rows: new Map(rows.map((row) => [toCollectionKey(row.id), row])),
    positions: indexRowPositions(rows),
  };
}

/**
 * The key of the body or footer row of this table that holds `target`, or null. A text control in
 * a row, such as the cell editor, keeps Alt+Arrow for its caret.
 */
function findRowKey(target: EventTarget, root: Element): string | null {
  if (isEditableTarget(target)) return null;
  const row = isElement(target) ? target.closest('[role="row"]') : null;
  if (!row || row.closest(`.${tableHooks.className}`) !== root) return null;
  return row.closest('thead') ? null : row.getAttribute('data-key');
}

function canMoveRow<T>(reorder: TableReorderOptions<T> | undefined, row: T): boolean {
  return reorder?.canMove?.(row) ?? true;
}

function findMovableRow<T extends TableRow>(
  snapshot: IndexedReorderSnapshot<T>,
  key: Key,
): T | undefined {
  const row = snapshot.index.rows.get(String(key));
  return row && canMoveRow(snapshot.reorder, row) && !snapshot.isRowDisabled(row) ? row : undefined;
}

/**
 * The move a drop on `target` makes, or null when it is not allowed or changes nothing. Only the
 * dragged rows that may move now go: a row gone, disabled or refused by `canMove` stays.
 */
function resolveDrop<T extends TableRow>(
  snapshot: IndexedReorderSnapshot<T>,
  target: CollectionDropTarget,
  keys: Iterable<Key>,
): CollectionMove | null {
  if (target.type !== 'item' || target.dropPosition === 'on') return null;
  const index = snapshot.index.keys;
  const targetKey = index.get(String(target.key));
  if (targetKey === undefined) return null;
  const moved = [...keys].flatMap((key) => {
    const original = index.get(String(key));
    return original !== undefined && findMovableRow(snapshot, String(key)) ? [original] : [];
  });
  if (moved.length === 0) return null;
  const move = { keys: moved, targetKey, position: target.dropPosition };
  return isWithinReorderGroup(snapshot.groupKeys, move) &&
    isEffectiveTableMove(snapshot.index.positions, move)
    ? move
    : null;
}

/** The move of `row` one step up or down, or null at either end. */
function resolveStep<T extends TableRow>(
  snapshot: IndexedReorderSnapshot<T>,
  row: T,
  step: -1 | 1,
): CollectionMove | null {
  const position = snapshot.index.positions.get(row.id) ?? -2;
  const target = snapshot.rows[position + step];
  if (!target) return null;
  const move: CollectionMove = {
    keys: [row.id],
    targetKey: target.id,
    position: step === 1 ? 'after' : 'before',
  };
  return isWithinReorderGroup(snapshot.groupKeys, move) ? move : null;
}

/** Where a row sits among the rows it moves between: those drawn, or those of its group. */
function readRowPlace<T extends TableRow>({ rows, groupKeys }: ReorderSnapshot<T>, key: Key) {
  const group = groupKeys?.get(key);
  const peers = groupKeys ? rows.filter((row) => groupKeys.get(row.id) === group) : rows;
  const index = peers.findIndex((row) => row.id === key);
  return toMovePlace(index, peers.length);
}

function renderDropIndicator(target: CollectionDropTarget) {
  return <DropIndicator target={target} className={tableHooks.slotClass('drop-indicator')} />;
}

/** The drag preview: the caller's content for the dragged rows, in the table's preview slot. */
function createDragPreview<T extends TableRow>(snapshot: ReorderSnapshot<T>) {
  const render = snapshot.reorder?.renderDragPreview;
  if (!render) return undefined;
  return (keys: ReadonlySet<Key>) => {
    const rows = snapshot.rows.filter((row) => keys.has(toCollectionKey(row.id)));
    return <div {...tableHooks.slot('drag-preview', { count: rows.length })}>{render(rows)}</div>;
  };
}

/** A press in rows that drag from anywhere, except from their text boxes and column resizers. */
function pressRow(event: PointerEvent<HTMLElement>) {
  keepHandleCellDraggable(event);
  yieldDragToControl(event);
}

/**
 * Reordering for a table: pointer and keyboard drag and drop through React Aria, plus Alt+Arrow
 * moves of the focused row. Every check reads the rows last rendered.
 */
export function useTableReorder<T extends TableRow>(snapshot: ReorderSnapshot<T>): TableReorder<T> {
  const { reorder, isRowDisabled } = snapshot;
  // A table that does not reorder reads no index, so a new sort or filter builds none.
  const isReordering = reorder !== undefined;
  const index = useMemo(
    () => indexRows(isReordering ? snapshot.rows : []),
    [isReordering, snapshot.rows],
  );
  const indexed = { ...snapshot, index };
  const dragAndDrop = useReorderDragAndDrop<CollectionMove>({
    resolveMove: (target, keys) => resolveDrop(indexed, target, keys),
    onMove: (move) => reorder?.onMove(move),
    // The text a dragged row carries to other drop targets: its own `id`, not its collection key.
    getTextValue: readKeyText,
    renderDropIndicator,
    renderDragPreview: createDragPreview(snapshot),
  });
  // Only top-level rows move, so nested rows draw disabled handles. A drawn top-level row is on the
  // current page, so the caller's rows answer as the page's would, through sorts and filters.
  // A table that does not reorder keeps one empty set, so new rows keep `isMovable` and the rows
  // drawn from it (UIC-TABLE-7.6).
  const topLevelRows = isReordering ? snapshot.topLevelRows : noRows;
  const topLevel = useMemo(() => new Set(topLevelRows), [topLevelRows]);
  const isMovable = useCallback(
    (row: T) => topLevel.has(row) && canMoveRow(reorder, row) && !isRowDisabled(row),
    [topLevel, reorder, isRowDisabled],
  );

  const moves = useMoveWatch((key) => readRowPlace(snapshot, key));
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    const step = readMoveStep(event);
    const key = step ? findRowKey(event.target, event.currentTarget) : null;
    const row = key === null ? undefined : findMovableRow(indexed, key);
    if (!reorder || !row || !step) return;
    const move = resolveStep(indexed, row, step);
    if (move) {
      noteMove(moves, row.id, getRowText(row, getRowHeaderColumns(snapshot.columns)));
      reorder.onMove(move);
    }
    event.preventDefault();
    event.stopPropagation();
  };

  const onDragStartCapture = (event: DragEvent<HTMLElement>) => {
    const key = findRowKey(event.target, event.currentTarget);
    if (key !== null && !findMovableRow(indexed, key)) event.preventDefault();
  };

  const isHandleTrigger = reorder?.dragTrigger === 'handle';
  return {
    dragAndDrop,
    isMovable,
    moves,
    rootProps: {
      onKeyDownCapture,
      onDragStartCapture,
      onPointerDownCapture: isHandleTrigger ? armHandleDrag : pressRow,
    },
  };
}
