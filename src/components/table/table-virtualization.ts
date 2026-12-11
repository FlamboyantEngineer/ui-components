'use client';

// Whether a table renders only the rows in view (specs/TABLE.md, UIC-TABLE-7.3).

import { useMemo } from 'react';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';
import { useIsClient } from '../../utils/use-is-client.js';
import { hasMoreItems } from '../../utils/walk-tree.js';
import type { TableProps } from './table.js';
import type { TableRow } from './table-rows.js';

type VirtualizationProps<T extends TableRow> = Pick<
  TableProps<T>,
  | 'virtualized'
  | 'rows'
  | 'getChildRows'
  | 'columns'
  | 'pagination'
  | 'pinnedRows'
  | 'cellWrap'
  | 'rowHeight'
  | 'serverRowCount'
>;

/** Whether the table draws more than 100 rows at once, nested rows included, open or not. */
function hasMoreRows<T extends TableRow>(
  { rows, getChildRows }: Pick<VirtualizationProps<T>, 'rows' | 'getChildRows'>,
  pageSize: number | undefined,
): boolean {
  const page = pageSize === undefined ? rows : rows.slice(0, pageSize);
  return hasMoreItems(
    page,
    (row) => getChildRows?.(row) ?? undefined,
    AUTOMATIC_VIRTUALIZATION_COUNT,
  );
}

/**
 * `resolveVirtualized` for a rendering table: the rows are counted again only when they, their
 * nested rows or the page size change, so sorting or filtering reads no row again.
 */
function useVirtualized<T extends TableRow>(props: VirtualizationProps<T>): boolean {
  const { virtualized, rows, getChildRows, pagination } = props;
  const pageSize = pagination?.pageSize;
  const hasManyRows = useMemo(
    () => virtualized === undefined && hasMoreRows({ rows, getChildRows }, pageSize),
    [virtualized, rows, getChildRows, pageSize],
  );
  return resolveVirtualized(props, hasManyRows);
}

/** The rows a table that virtualizes draws on the server by default. */
const SERVER_ROW_COUNT = 20;

/** Whether a table virtualizes now, and the rows it draws on the server while it does not yet. */
interface ClientVirtualization {
  virtualized: boolean;
  serverRowCount: number | undefined;
}

/**
 * Whether the table virtualizes now, and how many rows it draws while it does not yet. The server
 * knows no viewport, so a virtualizer would draw no row there: a table that virtualizes draws its
 * first `serverRowCount` rows as a plain table on the server and while hydrating, so the first
 * paint shows data, and virtualizes from the first client render after hydration (UIC-TABLE-7.3).
 */
export function useClientVirtualized<T extends TableRow>(
  props: VirtualizationProps<T>,
): ClientVirtualization {
  const virtualizes = useVirtualized(props);
  const isClient = useIsClient();
  if (!virtualizes || isClient) return { virtualized: virtualizes, serverRowCount: undefined };
  return { virtualized: false, serverRowCount: props.serverRowCount ?? SERVER_ROW_COUNT };
}

/**
 * Whether the table virtualizes: as `virtualized` says when it is set; otherwise when it draws more
 * than 100 rows at once (nested rows included, open or not) and virtualizing changes nothing a
 * reader sees. A virtualized table pins no column or row and keeps a fixed row height unless it measures its rows, so a table with a
 * pinned column, pinned rows or wrapping cells in fixed rows keeps drawing every row.
 */
export function resolveVirtualized<T extends TableRow>(
  props: VirtualizationProps<T>,
  hasManyRows = hasMoreRows(props, props.pagination?.pageSize),
): boolean {
  if (props.virtualized !== undefined) return props.virtualized;
  if (!hasManyRows) return false;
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
