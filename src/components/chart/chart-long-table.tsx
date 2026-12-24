'use client';

import { useMemo } from 'react';
import { Table } from '../table/table.js';
import type { ChartTable } from './chart.js';
import { chartHooks as hooks } from './chart-hooks.js';
import type { ChartValueTableProps } from './chart-value-table.js';

/** A long table, which draws only the rows near its view. Loaded when a chart first shows one. */
export function ChartLongTable({
  table,
  name,
}: {
  table: ChartTable;
  name: ChartValueTableProps['name'];
}) {
  const columns = useMemo(
    () =>
      table.columns.map((header, index) => ({
        id: `column-${index}`,
        header,
        isRowHeader: index === 0,
        getValue: (row: { cells: readonly string[] }) => row.cells[index] ?? '',
      })),
    [table],
  );
  const rows = useMemo(
    () => table.rows.map((cells, index) => ({ id: `row-${index}`, cells })),
    [table],
  );
  return (
    <Table
      {...name}
      className={hooks.slotClass('table')}
      columns={columns}
      rows={rows}
      virtualized
    />
  );
}
