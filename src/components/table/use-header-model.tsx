'use client';

import { useMemo, useState } from 'react';
import { readOwn } from '../../utils/read-own.js';
import { useLatest } from '../../utils/use-latest.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { TableColumnFilter } from './table-column-filter.js';
import { getColumnText, type TableColumnGroup } from './table-columns.js';
import { isEmptyFilterValue, setColumnFilter, type TableFilter } from './table-filters.js';
import type { TableHeaderModel } from './table-header.js';
import type { TableRow } from './table-rows.js';
import type { TableChildRows } from './table-tree.js';
import type { TableGrid } from './use-table-grid.js';

interface HeaderModelOptions<T extends TableRow> {
  columnGroups?: readonly TableColumnGroup[] | undefined;
  rows: readonly T[];
  getChildRows?: TableChildRows<T> | undefined;
  rowHeight: number;
  stickyHeader?: boolean | undefined;
  /** The measured widths of the columns sized by their content. */
  contentWidths: Readonly<Record<string, number>>;
}

const noGroups: readonly TableColumnGroup[] = [];
const noFilters: NonNullable<TableFilter['columns']> = {};

/** The header's callbacks, one identity each for the table's life; they act on the latest grid. */
function useHeaderActions<T extends TableRow>(grid: TableGrid<T>) {
  const latest = useLatest(grid);
  const [actions] = useState(() => ({
    onColumnResize: (id: string, width: number) => latest.current.widths.resizeColumn(id, width),
    onColumnResizeEnd: (id: string, width: number) =>
      latest.current.widths.endColumnResize(id, width),
    onColumnResizeCancel: () => latest.current.widths.cancelColumnResize(),
    onFilterChange: (id: string, value: Parameters<typeof setColumnFilter>[2]) => {
      const { view } = latest.current;
      view.onFilterChange(setColumnFilter(view.filter, id, value));
    },
  }));
  return actions;
}

/**
 * What the header row shows, from the grid and the table's own props. The model keeps its identity
 * while nothing the header shows changes, so a selection leaves the header, and with it React
 * Aria's collection, as it is (UIC-TABLE-7.6).
 */
export function useHeaderModel<T extends TableRow>(
  grid: TableGrid<T>,
  options: HeaderModelOptions<T>,
): TableHeaderModel<T> {
  const { view } = grid;
  const { rows, getChildRows } = options;
  const values = view.filter.columns ?? noFilters;
  const { onFilterChange, ...resizing } = useHeaderActions(grid);
  const filters = useMemo<Pick<TableHeaderModel<T>, 'isFiltered' | 'renderFilter'>>(
    () => ({
      isFiltered: (column) => !isEmptyFilterValue(readOwn(values, column.id)),
      renderFilter: (column) =>
        column.filter ? (
          <TableColumnFilter
            column={column}
            label={getColumnText(column)}
            value={readOwn(values, column.id)}
            rows={rows}
            getChildRows={getChildRows}
            onChange={(value) => onFilterChange(column.id, value)}
          />
        ) : null,
    }),
    [values, rows, getChildRows, onFilterChange],
  );
  return useShallowStable({
    ...resizing,
    ...filters,
    widths: useShallowStable(grid.widths.widths),
    contentWidths: options.contentWidths,
    widthsOwner: grid.widths.owner,
    groups: options.columnGroups ?? noGroups,
    rowHeight: options.rowHeight,
    pinOffsets: grid.pinOffsets,
    onPinOffsets: grid.onPinOffsets,
    hasStickyEdges: options.stickyHeader === true,
    onRowOffsets: grid.onRowOffsets,
    canSelectAll: grid.canSelectAll,
    sort: view.sort.descriptors,
    isMultipleSort: view.sort.isMultiple,
    columnDrag: grid.columnReorder.drag,
  });
}
