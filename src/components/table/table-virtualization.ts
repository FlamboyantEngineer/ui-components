// Whether a table renders only the rows in view (specs/TABLE.md, UIC-TABLE-7.3).

import type { TableProps } from './table.js';
import type { TableRow } from './table-rows.js';

/** Above this many rows, a table that loses nothing visible by it virtualizes by itself. */
const automaticRowCount = 100;

type VirtualizationProps<T extends TableRow> = Pick<
  TableProps<T>,
  'virtualized' | 'rows' | 'columns' | 'pagination' | 'pinnedRows' | 'cellWrap' | 'rowHeight'
>;

/**
 * Whether the table virtualizes: as `virtualized` says when it is set; otherwise when it draws more
 * than 100 rows at once and virtualizing changes nothing a reader sees. A virtualized table pins
 * no column or row and keeps a fixed row height unless it measures its rows, so a table with a
 * pinned column, pinned rows or wrapping cells in fixed rows keeps drawing every row.
 */
export function resolveVirtualized<T extends TableRow>(props: VirtualizationProps<T>): boolean {
  if (props.virtualized !== undefined) return props.virtualized;
  const drawn = Math.min(props.rows.length, props.pagination?.pageSize ?? Infinity);
  if (drawn <= automaticRowCount) return false;
  const pinsRows =
    (props.pinnedRows?.top?.length ?? 0) + (props.pinnedRows?.bottom?.length ?? 0) > 0;
  const pinsColumns = props.columns.some((column) => column.pin !== undefined);
  const wraps =
    props.rowHeight !== 'auto' &&
    [props.cellWrap, ...props.columns.map((column) => column.cellWrap)].some(
      (wrap) => wrap !== undefined && wrap !== 'nowrap',
    );
  return !pinsRows && !pinsColumns && !wraps;
}
