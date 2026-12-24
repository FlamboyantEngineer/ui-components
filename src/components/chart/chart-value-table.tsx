import { lazy, Suspense, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';
import { ProseTable } from '../prose-table/prose-table.js';
import type { ChartTable } from './chart.js';
import { chartHooks as hooks } from './chart-hooks.js';

export interface ChartValueTableProps {
  /** The values, or a function that builds them. */
  table: ChartTable | (() => ChartTable);
  name: Pick<AriaLabellingProps, 'aria-label' | 'aria-labelledby'>;
}

const importLongTable = () => import('./chart-long-table.js');

/** The full table is code most readers never need, so it loads when a long table view opens. */
const ChartLongTable = lazy(async () => ({ default: (await importLongTable()).ChartLongTable }));

const isLongTable = (table: ChartTable) => table.rows.length > AUTOMATIC_VIRTUALIZATION_COUNT;

/**
 * Starts loading what the table view of `table` needs before the reader opens it. A table given as
 * a function is built only while it shows, so its length is not known yet and nothing loads.
 */
export function preloadValueTable(table: ChartValueTableProps['table']) {
  if (typeof table === 'function' || !isLongTable(table)) return;
  // A failed load is tried again, and reported, when the view opens.
  importLongTable().catch(() => {});
}

function PlainValueTable({
  table,
  name,
}: {
  table: ChartTable;
  name: ChartValueTableProps['name'];
}) {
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

/**
 * The table view: the first column names each row. A table of more rows than a list draws at once
 * is a `Table`, which draws the rows in view, and until its code has loaded its first rows stand in
 * for it; a shorter one is plain text to select and print.
 */
export function ChartValueTable({ table: source, name }: ChartValueTableProps) {
  const table = useMemo(() => (typeof source === 'function' ? source() : source), [source]);
  if (isLongTable(table)) {
    const start = { ...table, rows: table.rows.slice(0, AUTOMATIC_VIRTUALIZATION_COUNT) };
    return (
      <Suspense fallback={<PlainValueTable table={start} name={name} />}>
        <ChartLongTable table={table} name={name} />
      </Suspense>
    );
  }
  return <PlainValueTable table={table} name={name} />;
}
