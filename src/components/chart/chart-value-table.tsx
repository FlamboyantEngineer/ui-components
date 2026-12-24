'use client';

import { useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';
import { ProseTable } from '../prose-table/prose-table.js';
import { Table } from '../table/table.js';
import type { ChartTable } from './chart.js';
import { chartHooks as hooks } from './chart-hooks.js';

interface ChartValueTableProps {
  /** The values, or a function that builds them. */
  table: ChartTable | (() => ChartTable);
  name: Pick<AriaLabellingProps, 'aria-label' | 'aria-labelledby'>;
}

/** A long table, which draws only the rows near its view. */
function LongTable({ table, name }: { table: ChartTable; name: ChartValueTableProps['name'] }) {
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

/**
 * The table view: the first column names each row. A table of more rows than a list draws at once
 * is a `Table`, which draws the rows in view; a shorter one is plain text to select and print.
 */
export function ChartValueTable({ table: source, name }: ChartValueTableProps) {
  const table = useMemo(() => (typeof source === 'function' ? source() : source), [source]);
  if (table.rows.length > AUTOMATIC_VIRTUALIZATION_COUNT) {
    return <LongTable table={table} name={name} />;
  }
  return (
    <ProseTable
      className={hooks.slotClass('table')}
      {...name}
      header={table.columns.map((content, index) => ({
        id: String(index),
        content,
        isRowHeader: index === 0,
      }))}
      rows={table.rows.map((cells, row) => ({
        id: String(row),
        cells: cells.map((content, index) => ({ id: String(index), content })),
      }))}
    />
  );
}
