'use client';

import { useMemo } from 'react';
import { useControlledHandover } from '../../core/controllable-state.js';
import { usePersistentState } from '../../core/provider.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import type { TableColumnWidths } from './column-sizing.js';
import {
  applyColumnMove,
  arrangeColumns,
  keepAbsentColumns,
  readColumnLayout,
  storedColumnsCodec,
  type TableColumnLayout,
  type TableColumnMove,
} from './table-columns.js';
import type { TableColumn } from './table-rows.js';

/** Whether two column lists hold the same column objects in the same order. */
const isSameColumns = <T>(left: readonly T[], right: readonly T[]) =>
  left.length === right.length && left.every((column, index) => column === right[index]);

interface ColumnLayoutOptions<T> {
  columns: readonly TableColumn<T>[];
  /** Controlled layout. */
  columnLayout?: TableColumnLayout | undefined;
  /** Initial layout while the table owns it and nothing is stored. */
  defaultColumnLayout?: TableColumnLayout | undefined;
  onColumnLayoutChange?: ((layout: TableColumnLayout) => void) | undefined;
  /** The table's storage key, under which the layout persists. */
  persistKey?: string | undefined;
}

export interface ColumnLayout<T> {
  layout: TableColumnLayout;
  /** The columns the table draws, in display order. */
  visibleColumns: readonly TableColumn<T>[];
  /** Shows only the given hideable columns; the others stay as they are. */
  setHidden: (hidden: readonly string[]) => void;
  /** Moves a column; moves between columns pinned to different edges do nothing. */
  moveColumn: (move: TableColumnMove) => void;
  /** Keeps the widths the reader set by resizing. */
  setWidths: (widths: TableColumnWidths) => void;
}

/**
 * The order, visibility and resized widths of a table's columns: the caller's when controlled, else
 * the table's own, persisted under `persistKey` and restored on mount.
 */
export function useColumnLayout<T>(options: ColumnLayoutOptions<T>): ColumnLayout<T> {
  const { columns, columnLayout, onColumnLayoutChange, persistKey } = options;
  const [stored, setStored] = usePersistentState<unknown>(
    persistKey,
    options.defaultColumnLayout ?? {},
    {
      codec: storedColumnsCodec,
    },
  );
  // On release a storage key restores the stored layout; without one the last controlled one stays.
  useControlledHandover(columnLayout, persistKey === undefined ? setStored : undefined);
  const layout = useMemo(
    () => columnLayout ?? readColumnLayout(stored, columns),
    [columnLayout, stored, columns],
  );
  // A new width changes neither which columns show nor their order: the same array is kept, so the
  // rows drawn from it are not drawn again (UIC-TABLE-7.6).
  const visibleColumns = useEqualValue(
    useMemo(() => arrangeColumns(columns, layout), [columns, layout]),
    isSameColumns,
  );

  const setLayout = (next: TableColumnLayout) => {
    if (columnLayout === undefined) setStored(keepAbsentColumns(next, stored, columns));
    onColumnLayoutChange?.(next);
  };

  return {
    layout,
    visibleColumns,
    setHidden: (hidden) => setLayout({ ...layout, hidden: [...hidden] }),
    moveColumn: (move) => {
      const order = applyColumnMove(columns, layout, move);
      if (order) setLayout({ ...layout, order });
    },
    setWidths: (widths) => setLayout({ ...layout, widths }),
  };
}
