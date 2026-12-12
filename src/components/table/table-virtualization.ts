'use client';

// Whether a table renders only the rows in view (specs/TABLE.md, UIC-TABLE-7.3).

import { useMemo } from 'react';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';
import { useIsClient } from '../../utils/use-is-client.js';
import { hasMoreItems } from '../../utils/walk-tree.js';
import type { TableProps } from './table.js';
import type { TableBodyNode } from './table-groups.js';
import type { TableRow } from './table-rows.js';
import type { TableNode } from './table-tree.js';

type VirtualizationProps<T extends TableRow> = Pick<
  TableProps<T>,
  'virtualized' | 'columns' | 'pinnedRows' | 'cellWrap' | 'rowHeight' | 'serverRowCount'
>;

/** The rows a table that virtualizes draws on the server by default. */
const SERVER_ROW_COUNT = 20;

/**
 * The first `budget.left` nodes in reading order, nested ones counted, each kept whole where none of
 * its descendants is dropped.
 */
function takeNodes<T, N extends TableBodyNode<T>>(
  nodes: readonly N[],
  budget: { left: number },
): N[] {
  const taken: N[] = [];
  for (const node of nodes) {
    if (budget.left <= 0) break;
    budget.left -= 1;
    // A group's children are rows or groups, a row's are rows: each keeps its own kind.
    const children: readonly TableBodyNode<T>[] = takeNodes<T, TableBodyNode<T>>(
      node.children,
      budget,
    );
    // Trimming a grandchild can leave every direct child in place.
    const kept =
      children.length === node.children.length &&
      children.every((child, i) => child === node.children[i]);
    taken.push(kept ? node : { ...node, children });
  }
  return taken;
}

/**
 * Count only the current page's data rows for automatic virtualization. During SSR and hydration,
 * draw a bounded prefix of the actual body (including group headers) as a plain table. React Aria
 * commits its server collection once per row, reading every row so far at each commit.
 */
export function useClientVirtualized<T extends TableRow>(
  props: VirtualizationProps<T>,
  page: readonly TableNode<T>[],
  body: readonly TableBodyNode<T>[],
) {
  const virtualizes = resolveVirtualized(props, page);
  const isClient = useIsClient();
  const limit = virtualizes && !isClient ? (props.serverRowCount ?? SERVER_ROW_COUNT) : undefined;
  const drawnNodes = useMemo(
    () => (limit === undefined ? body : takeNodes<T, TableBodyNode<T>>(body, { left: limit })),
    [body, limit],
  );
  return { isVirtualized: virtualizes && isClient, drawnNodes };
}

/**
 * Whether the table virtualizes: as `virtualized` says when it is set; otherwise when it draws more
 * than 100 rows at once (nested rows included, open or not) and virtualizing changes nothing a
 * reader sees. A virtualized table pins no column or row and keeps a fixed row height unless it measures its rows, so a table with a
 * pinned column, pinned rows or wrapping cells in fixed rows keeps drawing every row.
 */
export function resolveVirtualized<T extends TableRow>(
  props: VirtualizationProps<T>,
  page: readonly TableNode<T>[],
): boolean {
  if (props.virtualized !== undefined) return props.virtualized;
  const pinsRows =
    (props.pinnedRows?.top?.length ?? 0) + (props.pinnedRows?.bottom?.length ?? 0) > 0;
  const pinsColumns = props.columns.some((column) => column.pin !== undefined);
  const wraps =
    props.rowHeight !== 'auto' &&
    [props.cellWrap, ...props.columns.map((column) => column.cellWrap)].some(
      (wrap) => wrap !== undefined && wrap !== 'nowrap',
    );
  if (pinsRows || pinsColumns || wraps) return false;
  return hasMoreItems(page, (node) => node.children, AUTOMATIC_VIRTUALIZATION_COUNT);
}
