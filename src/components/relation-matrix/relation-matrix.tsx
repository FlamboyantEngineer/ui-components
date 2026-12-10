'use client';

// A traceability matrix: row items × column items with a mark in each related cell, on the
// library's own grid that windows both axes, since React Aria's table renders every column of a
// row. Its keyboard contract is in specs/RELATION-MATRIX.md (UIC-RELATION-MATRIX-4.2).

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { shouldVirtualize } from '../../utils/automatic-virtualization.js';
import { readSizeProp } from '../../utils/number-props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import type { MatrixPosition } from './matrix-navigation.js';
import { RelationMatrixHeader } from './relation-matrix-header.js';
import { relationMatrixHooks as hooks } from './relation-matrix-hooks.js';
import {
  type RelationMatrixAxisAction,
  type RelationMatrixAxisOperation,
  type RelationMatrixCell,
  type RelationMatrixItem,
  type RelationMatrixKind,
  type RelationMatrixMenuIcons,
  useMatrixMenu,
} from './relation-matrix-menu.js';
import type { RelationMatrixIndex, RelationMatrixRelation } from './relation-matrix-model.js';
import {
  RelationMatrixRow,
  type RelationMatrixRowContext,
  useRowContext,
} from './relation-matrix-row.js';
import { useMatrixNavigation } from './use-matrix-navigation.js';
import { useMatrixWindow } from './use-matrix-window.js';
import { useRelationIndex } from './use-relation-index.js';

export type {
  RelationMatrixAxisAction,
  RelationMatrixAxisOperation,
  RelationMatrixCell,
  RelationMatrixItem,
  RelationMatrixKind,
  RelationMatrixMenuAction,
  RelationMatrixMenuIcons,
} from './relation-matrix-menu.js';

/** How the stylesheet fits long column labels: turned on their side, or cut. */
export type RelationMatrixColumnLabels = 'rotated' | 'truncated';

export interface RelationMatrixProps
  extends BaseProps, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** The row items, in order. */
  rows: readonly RelationMatrixItem[];
  /** The column items, in order. */
  columns: readonly RelationMatrixItem[];
  /** The relations between row and column items, at most one per cell. */
  relations: readonly RelationMatrixRelation[];
  /** The kinds the relations name. */
  kinds?: readonly RelationMatrixKind[] | undefined;
  /** Names the row headers' column, in the corner. Defaults to the provider's `relationItems`. */
  rowsLabel?: string | undefined;
  /** How the stylesheet fits long column labels. Defaults to `rotated`. */
  columnLabels?: RelationMatrixColumnLabels | undefined;
  /** Called when a body cell is pressed or Enter or Space is pressed on it, to add or remove a relation. */
  onCellAction?: ((cell: RelationMatrixCell) => void) | undefined;
  /**
   * Gives every body cell a context menu that sets its relation to one of `kinds` or removes it,
   * and is called with the cell and the relation it should hold (`null` to remove it).
   */
  onRelationChange?: ((cell: RelationMatrixCell) => void) | undefined;
  /**
   * Gives every row and column header a context menu that moves its item, inserts one beside it or
   * removes it, and is called with the chosen action for the owner to apply.
   */
  onAxisAction?: ((action: RelationMatrixAxisAction) => void) | undefined;
  /** The header actions `onAxisAction` offers. Defaults to all: `move`, `insert` and `remove`. */
  axisActions?: readonly RelationMatrixAxisOperation[] | undefined;
  /**
   * Icons for the menus' built-in actions, by action: a header's `move-before`, `move-after`,
   * `insert-before`, `insert-after` and `remove`, and a cell's `remove-relation`. They have none by
   * default; a cell's kinds take each kind's `glyph`.
   */
  menuIcons?: RelationMatrixMenuIcons | undefined;
  /**
   * Renders only the rows and columns in view; the stylesheet bounds the matrix's size. Unset, it
   * virtualizes by itself while either axis has more than 100 entries.
   */
  virtualized?: boolean | undefined;
  /**
   * The height of every row in pixels, while virtualized. Unset, a matrix that virtualizes by
   * itself takes the height of its first drawn row header, at least 32; `virtualized` alone fixes
   * 32.
   */
  rowHeight?: number | undefined;
  /** The width of every column in pixels. Defaults to 32. */
  columnWidth?: number | undefined;
}

/**
 * Whether the matrix virtualizes, its counts and its row height: `rowHeight`, or, for a matrix that virtualizes
 * by itself without one, the height the stylesheet gives its first drawn row header, at least the
 * default, so turning windowing on past 100 entries keeps the rows as tall as they were drawn in
 * flow.
 */
function useMatrixSizing(
  root: RefObject<HTMLDivElement | null>,
  props: Pick<RelationMatrixProps, 'rows' | 'columns' | 'virtualized' | 'rowHeight'>,
) {
  const { rows, columns, virtualized: virtualizedProp, rowHeight } = props;
  const rowCount = rows.length;
  const virtualized = shouldVirtualize(Math.max(rowCount, columns.length), virtualizedProp);
  const isMeasured = virtualized && virtualizedProp === undefined && rowHeight === undefined;
  const [header, setHeader] = useState<HTMLElement | null>(null);
  // Windowing removes the measured header once it scrolls away; it keeps its last size, and a header
  // still drawn stays measured when the rows change.
  useLayoutEffect(() => {
    const first = isMeasured
      ? (root.current?.querySelector<HTMLElement>(`.${hooks.slotClass('row-header')}`) ?? null)
      : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The first row header exists only once the rows are committed.
    setHeader((last) => {
      if (!isMeasured) return null;
      return last?.isConnected === true ? last : first;
    });
  }, [root, isMeasured, rowCount]);
  const size = useElementSize(header, { box: 'border-box', enabled: isMeasured });
  const measured = Math.max(defaultRowHeight, Math.ceil(size?.height ?? 0));
  const resolvedHeight = isMeasured
    ? measured
    : readSizeProp(rowHeight, defaultRowHeight, 'RelationMatrix rowHeight');
  return { virtualized, rowHeight: resolvedHeight, rowCount, columnCount: columns.length };
}

const allAxisActions: readonly RelationMatrixAxisOperation[] = ['move', 'insert', 'remove'];
const defaultRowHeight = 32;
const defaultColumnWidth = 32;

/**
 * The body rows. A row group holds at least one row, so a matrix without rows has the header row
 * alone.
 */
function RelationMatrixBody({
  rows,
  rowIndices,
  index,
  context,
  focus,
  isFocusWithin,
}: {
  rows: readonly RelationMatrixItem[];
  rowIndices: readonly number[];
  index: RelationMatrixIndex;
  context: RelationMatrixRowContext;
  focus: MatrixPosition;
  isFocusWithin: boolean;
}) {
  if (rows.length === 0) return null;
  const { virtualized, rowHeight } = context;
  return (
    <div
      role="rowgroup"
      {...hooks.slot('body')}
      style={virtualized ? { position: 'relative', height: rows.length * rowHeight } : undefined}
    >
      {rowIndices.map((rowIndex) => {
        const row = requireDefined(rows[rowIndex]);
        const isFocusedRow = focus.row === rowIndex;
        return (
          <RelationMatrixRow
            key={toKeyIdentity(row.id)}
            {...{ row, rowIndex, context }}
            relations={index.row(row.id)}
            focusedColumn={isFocusedRow ? focus.column : null}
            isCurrent={isFocusWithin && isFocusedRow}
          />
        );
      })}
    </div>
  );
}

/**
 * A matrix of row items × column items: a grid with a header row pinned to the top and a row
 * header column pinned to the start, each header with its relation count (rows and columns without
 * one publish `data-uncovered`), and a mark in each related cell by its relation's kind. Arrow
 * keys, PageUp, PageDown, Home and End move between cells; with `onCellAction`, a press or Enter on
 * a cell reports it so the owner can add or remove the relation. `virtualized` windows both axes, by itself past 100 rows or columns.
 */
export function RelationMatrix({
  rows,
  columns,
  relations,
  kinds,
  rowsLabel,
  columnLabels = 'rotated',
  onCellAction,
  onRelationChange,
  onAxisAction,
  axisActions = allAxisActions,
  menuIcons,
  virtualized: virtualizedProp,
  rowHeight: rowHeightProp,
  columnWidth = defaultColumnWidth,
  className,
  ref,
  ...rest
}: RelationMatrixProps) {
  const [root, setRoot] = useForwardedRef(ref);
  const sizing = { rows, columns, virtualized: virtualizedProp, rowHeight: rowHeightProp };
  const { virtualized, rowHeight, ...counts } = useMatrixSizing(root, sizing);
  const header = useRef<HTMLDivElement>(null);
  const corner = useRef<HTMLDivElement>(null);
  const { index, kindMap, onCellPress, rowIds, columnIds } = useRelationIndex(
    { rows, columns, relations, kinds },
    onCellAction,
  );
  const navigation = useMatrixNavigation({ root, rowIds, columnIds, onCellAction: onCellPress });
  const view = useMatrixWindow({
    root,
    header,
    corner,
    virtualized,
    ...counts,
    rowHeight,
    columnWidth: readSizeProp(columnWidth, defaultColumnWidth, 'RelationMatrix columnWidth'),
    focus: navigation.focus,
  });
  const menus = useMatrixMenu(
    { root, rows, columns, index, kinds, onRelationChange, onAxisAction, axisActions, menuIcons },
    { ownRef: setRoot, onKeyDown: navigation.gridProps.onKeyDown },
  );
  const context = useRowContext(view, {
    columns,
    kinds: kindMap,
    isActionable: Boolean(onCellAction),
    onCellPress,
    virtualized,
    rowHeight,
  });
  return (
    <div
      role="grid"
      aria-rowcount={rows.length + 1}
      aria-colcount={columns.length + 1}
      {...rest}
      {...hooks.root({
        className,
        props: rest,
        data: { columnLabels, virtualized, actionable: Boolean(onCellAction) },
      })}
      {...navigation.gridProps}
      {...menus.targetProps}
      onScroll={view.onScroll}
    >
      <RelationMatrixHeader
        {...{ headerRef: header, cornerRef: corner, columns, indices: view.columns }}
        {...{ tracks: view.tracks, index, rowsLabel }}
        {...{ focus: navigation.focus, isFocusWithin: navigation.isFocusWithin }}
      />
      <RelationMatrixBody
        {...{ rows, rowIndices: view.rows, index, context }}
        {...{ focus: navigation.focus, isFocusWithin: navigation.isFocusWithin }}
      />
      {menus.menu}
    </div>
  );
}
