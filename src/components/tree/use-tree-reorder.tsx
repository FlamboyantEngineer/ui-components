'use client';

import { useCallback, useMemo } from 'react';
import type { Key, ReorderOptions } from '../../core/props.js';
import { createDropIndicator } from '../../utils/create-drop-indicator.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { type MoveWatch, noteMove, toMovePlace, useMoveWatch } from '../../utils/move-status.js';
import {
  resolveTreeDrop,
  resolveTreeKeyboardMove,
  type TreeKeyboardMove,
  type TreeMove,
  type TreeMoveRow,
} from '../../utils/tree-reorder.js';
import { getVisibleTreeRows } from '../../utils/tree-visible-rows.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  type CollectionDragAndDropOptions,
  type CollectionDropTarget,
  useReorderDragAndDrop,
} from '../../utils/use-reorder-drag-and-drop.js';
import { treeHooks as hooks } from './tree-hooks.js';
import type { TreeItemData } from './tree-props.js';
import type { TreeExpansion } from './use-tree-expansion.js';

/**
 * The owner's half of a reorderable tree (`ReorderOptions`): which rows move, where they may go,
 * and what to do with a move.
 */
export interface TreeReorderOptions<T> extends ReorderOptions<TreeMove> {
  /** Whether a row can be moved. Defaults to every row. Disabled rows never move. */
  canMove?: ((item: T) => boolean) | undefined;
  /**
   * Whether `item` may be placed among `parent`'s children (`null`: the top level). Without it,
   * rows only move among their own siblings.
   */
  canMoveInto?: ((item: T, parent: T | null) => boolean) | undefined;
}

/** What reordering reads from the tree. */
interface TreeReorderSource<T extends TreeItemData> {
  items: readonly T[];
  reorder: TreeReorderOptions<T> | undefined;
  disabledKeys: Iterable<Key> | undefined;
  expansion: TreeExpansion;
  getChildren: (item: T) => readonly T[] | undefined;
  getTextValue: (item: T) => string;
}

/** A reorderable tree's movable rows and keyboard moves. */
export interface TreeReorder {
  /** Whether the visible row `key` can be moved. */
  isMovable: (key: Key) => boolean;
  /** The `aria-keyshortcuts` value of a movable row. */
  keyShortcuts: string;
  /** Only a row's drag handle starts its pointer drag. */
  isHandleDrag: boolean;
  /** Reports the move a chord makes; returns whether the chord belongs to reordering. */
  moveByKeyboard: (request: TreeKeyboardMove) => boolean;
}

const renderDropIndicator = createDropIndicator(hooks.slotClass('drop-indicator'));
const siblingShortcuts = 'Alt+ArrowUp Alt+ArrowDown';
const parentShortcuts = 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight';

/** The move a drop on `target` makes, of one row or several. React Aria's `on` is `inside`. */
function resolveDropMove<T>(
  rows: readonly TreeMoveRow<T>[],
  reorder: TreeReorderOptions<T> | undefined,
  { target, keys }: { target: CollectionDropTarget; keys: ReadonlySet<Key> },
): TreeMove | null {
  if (!reorder || keys.size === 0 || target.type !== 'item') return null;
  const position = target.dropPosition === 'on' ? 'inside' : target.dropPosition;
  return resolveTreeDrop(rows, { keys: [...keys], targetKey: target.key, position }, reorder);
}

/** The visible rows with their movability, while the tree is reorderable. */
function useMoveRows<T extends TreeItemData>(source: TreeReorderSource<T>) {
  const { items, reorder, disabledKeys, expansion, getChildren } = source;
  const canMove = reorder?.canMove;
  const hasReorder = reorder !== undefined;
  const disabled = useMemo(() => new Set<Key>(disabledKeys ?? []), [disabledKeys]);
  const { expandedKeys } = expansion;
  return useMemo(
    () =>
      hasReorder
        ? getVisibleTreeRows(items, {
            expandedKeys,
            getChildren,
            isMovable: (item) => !disabled.has(item.id) && (canMove?.(item) ?? true),
            isDisabled: (item) => disabled.has(item.id),
          })
        : [],
    [hasReorder, canMove, items, expandedKeys, getChildren, disabled],
  );
}

/** Where a visible row sits among its siblings, under its parent. */
function readRowPlace<T>(
  rows: readonly TreeMoveRow<T>[],
  key: Key,
  getTextValue: (item: T) => string,
) {
  const row = rows.find((entry) => entry.key === key);
  if (!row) return null;
  const siblings = rows.filter((entry) => entry.parentKey === row.parentKey);
  const parent = rows.find((entry) => entry.key === row.parentKey);
  const container = parent ? { key: parent.key, name: getTextValue(parent.item) } : null;
  return toMovePlace(siblings.indexOf(row), siblings.length, container);
}

/** The tree's reordering, `null` while it is not reorderable, and its drag and drop options. */
interface TreeReorderState {
  reordering: TreeReorder | null;
  /** What `MoveStatus` announces the Alt+Arrow moves from. */
  moves: MoveWatch;
  /** Always present; the tree hands React Aria hooks for them once it has reordered. */
  dragAndDrop: CollectionDragAndDropOptions;
}

/**
 * Reordering for the tree: pointer and keyboard drag and drop, plus Alt+Arrow moves, each checked
 * against the rows the tree last rendered.
 */
export function useTreeReorder<T extends TreeItemData>(
  source: TreeReorderSource<T>,
): TreeReorderState {
  const rows = useMoveRows(source);
  const latest = useLatest({ rows, source });
  const report = useCallback(
    (move: TreeMove) => {
      const { expansion, reorder } = latest.current.source;
      if (move.position === 'inside') expansion.expand(move.targetKey);
      reorder?.onMove(move);
    },
    [latest],
  );
  const dragAndDrop = useReorderDragAndDrop<TreeMove>({
    resolveMove: (target, keys) =>
      resolveDropMove(rows, source.reorder, {
        target: target.type === 'item' ? { ...target, key: fromCollectionKey(target.key) } : target,
        keys: new Set([...keys].map(fromCollectionKey)),
      }),
    onMove: report,
    getTextValue: (key) => {
      const original = fromCollectionKey(key);
      const row = rows.find((entry) => entry.key === original);
      return row ? source.getTextValue(row.item) : String(key);
    },
    renderDropIndicator,
  });
  const moves = useMoveWatch((key) => readRowPlace(rows, key, source.getTextValue));
  const { requestRef } = moves;
  const moveByKeyboard = useCallback(
    (request: TreeKeyboardMove) => {
      const { rows: current, source: owner } = latest.current;
      const move = owner.reorder && resolveTreeKeyboardMove(current, request, owner.reorder);
      const moved = current.find((row) => row.key === request.key);
      if (move && moved) {
        const { getTextValue } = owner;
        const readPlace = (key: Key) => readRowPlace(current, key, getTextValue);
        noteMove({ requestRef, readPlace }, moved.key, getTextValue(moved.item));
        report(move);
      }
      return move !== undefined;
    },
    [report, latest, requestRef],
  );
  const movable = useMemo(
    () => new Set(rows.filter((row) => row.isMovable).map((row) => row.key)),
    [rows],
  );
  const isMovable = useCallback((key: Key) => movable.has(key), [movable]);
  const hasReorder = source.reorder !== undefined;
  const keyShortcuts = source.reorder?.canMoveInto ? parentShortcuts : siblingShortcuts;
  const isHandleDrag = source.reorder?.dragTrigger === 'handle';
  const reordering = useMemo(
    () => (hasReorder ? { isMovable, keyShortcuts, isHandleDrag, moveByKeyboard } : null),
    [hasReorder, isMovable, keyShortcuts, isHandleDrag, moveByKeyboard],
  );
  return { reordering, moves, dragAndDrop };
}
