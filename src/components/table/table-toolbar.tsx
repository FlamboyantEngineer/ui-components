'use client';

import { orderColumns } from './table-columns.js';
import { TableColumnsMenu } from './table-columns-menu.js';
import { tableHooks as hooks } from './table-hooks.js';
import type { TableColumn, TableRow } from './table-rows.js';
import { TableSearch } from './table-search.js';
import type { TableGrid } from './use-table-grid.js';

/**
 * The search field and columns menu above the grid; nothing without a search box or a column that
 * allows hiding.
 */
export function TableToolbar<T extends TableRow>({
  grid,
  columns,
  search,
}: {
  grid: TableGrid<T>;
  /** Every column, in declared order. */
  columns: readonly TableColumn<T>[];
  /** The search box's label, for a filterable table. */
  search: string | null;
}) {
  const { view } = grid;
  const { layout, setHidden } = grid.layout;
  const hasMenu = columns.some((column) => column.allowsHiding);
  if (search === null && !hasMenu) return null;
  return (
    <div {...hooks.slot('toolbar')}>
      {search === null ? null : (
        <TableSearch
          label={search}
          value={view.filter.query ?? ''}
          onChange={(query) => view.onFilterChange({ ...view.filter, query })}
        />
      )}
      {hasMenu ? (
        <TableColumnsMenu
          columns={orderColumns(columns, layout.order)}
          hidden={layout.hidden ?? []}
          onHiddenChange={setHidden}
        />
      ) : null}
    </div>
  );
}
