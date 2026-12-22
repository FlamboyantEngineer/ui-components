'use client';

// Whether a table renders only the rows in view (specs/TABLE.md, UIC-TABLE-7.3).

import { useMemo } from 'react';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';
import { HELD_ITEM_LIMIT, useHeldVirtualization } from '../../utils/use-held-virtualization.js';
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

const readChildren = <T>(node: TableNode<T>) => node.children;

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
 * The mode waits while the reader is in a control of the table (`useHeldVirtualization`).
 */
export function useClientVirtualized<T extends TableRow>(
  props: VirtualizationProps<T>,
  page: readonly TableNode<T>[],
  body: readonly TableBodyNode<T>[],
) {
  const { isVirtualized: virtualizes, onFocusCapture } = useHeldVirtualization({
    virtualizes: resolveVirtualized(props, page),
    isAutomatic: props.virtualized === undefined && canVirtualize(props),
    canDrawAll: () => !hasMoreItems(page, readChildren, HELD_ITEM_LIMIT),
  });
  const isClient = useIsClient();
  const limit = virtualizes && !isClient ? (props.serverRowCount ?? SERVER_ROW_COUNT) : undefined;
  const nodes = useMemo(
    () => (limit === undefined ? body : takeNodes<T, TableBodyNode<T>>(body, { left: limit })),
    [body, limit],
  );
  return { isVirtualized: virtualizes && isClient, onFocusCapture, nodes };
}

/**
 * Whether a virtualized table measures its rows: on request, and when it virtualizes by itself with
 * no row height set, so that opened details, tall cells and wrapped text keep their heights.
 */
export function measuresTableRows<T extends TableRow>({
  virtualized,
  rowHeight,
}: Pick<TableProps<T>, 'virtualized' | 'rowHeight'>): boolean {
  return rowHeight === 'auto' || (rowHeight === undefined && virtualized === undefined);
}

/**
 * Whether virtualizing changes nothing a reader sees: a virtualized table pins no column or row, and
 * clips wrapped text at a fixed row height.
 */
function canVirtualize<T extends TableRow>(props: VirtualizationProps<T>): boolean {
  const pinsRows =
    (props.pinnedRows?.top?.length ?? 0) + (props.pinnedRows?.bottom?.length ?? 0) > 0;
  const pinsColumns = props.columns.some((column) => column.pin !== undefined);
  const wraps =
    !measuresTableRows(props) &&
    [props.cellWrap, ...props.columns.map((column) => column.cellWrap)].some(
      (wrap) => wrap !== undefined && wrap !== 'nowrap',
    );
  return !pinsRows && !pinsColumns && !wraps;
}

/**
 * Whether the table virtualizes: as `virtualized` says when it is set; otherwise when it draws more
 * than 100 rows at once (nested rows included, open or not) and virtualizing changes nothing a
 * reader sees (`canVirtualize`).
 */
export function resolveVirtualized<T extends TableRow>(
  props: VirtualizationProps<T>,
  page: readonly TableNode<T>[],
): boolean {
  if (props.virtualized !== undefined) return props.virtualized;
  return canVirtualize(props) && hasMoreItems(page, readChildren, AUTOMATIC_VIRTUALIZATION_COUNT);
}
