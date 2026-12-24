'use client';

import type { ReactNode } from 'react';
import type { MarkdownList, MarkdownTable } from './markdown-nodes.js';
import {
  assembleMarkdownBlock,
  type RenderContext,
  renderMarkdownItem,
  renderTableHeader,
  renderTableRow,
  type TableParts,
} from './markdown-render.js';
import { type holdsFragmentLink, signMarkdownNode } from './markdown-signature.js';

/** Whether a node an earlier render drew must be drawn again though its content is the same. */
export type IsStale = (part: Parameters<typeof holdsFragmentLink>[0]) => boolean;

/** A list or table as it was drawn, piece by piece, so the next chunk draws only new pieces. */
export interface DrawnParts {
  /** Signs what every piece depends on: a list's own fields, or a table's alignment and heading. */
  head: string;
  /** The signatures of the items or rows, by position. */
  signatures: readonly string[];
  /** A list's items, by position. */
  items: readonly ReactNode[];
  /** A table's heading and rows, unless the caller's `renderNode` drew the table. */
  table: TableParts | undefined;
  element: ReactNode;
}

/**
 * Draws a top-level list or table that was parsed afresh, reusing the items or rows of the
 * `previous` one at its position whose content is the same: only those a chunk added or changed
 * are drawn. The whole element is kept when nothing changed.
 */
export function drawBlockParts(
  block: MarkdownList | MarkdownTable,
  { index, context, isStale }: { index: number; context: RenderContext; isStale: IsStale },
  previous: DrawnParts | undefined,
): DrawnParts {
  const isList = block.type === 'list';
  const nodes = isList ? block.children : block.rows;
  const head = signMarkdownNode(
    isList ? ['list', block.ordered, block.start, block.tight] : [block.align, block.header],
  );
  const signatures = nodes.map((node) => signMarkdownNode(node));
  const kept = previous?.head === head && (isList || !isStale(block.header)) ? previous : undefined;
  const reuses = nodes.map(
    (node, part) => kept?.signatures[part] === signatures[part] && !isStale(node),
  );
  if (kept?.signatures.length === nodes.length && !reuses.includes(false)) return kept;
  const items = isList
    ? block.children.map((item, part) =>
        reuses[part] ? kept?.items[part] : renderMarkdownItem(item, { part, list: block }, context),
      )
    : [];
  let table: TableParts | undefined;
  const drawTable = (node: MarkdownTable) => {
    table = {
      header: kept?.table?.header ?? renderTableHeader(node, context),
      rows: node.rows.map(
        (row, part) =>
          (reuses[part] ? kept?.table?.rows[part] : undefined) ??
          renderTableRow(row, part, context),
      ),
    };
    return table;
  };
  const element = assembleMarkdownBlock({ node: block, index, drawTable }, items, context);
  return { head, signatures, items, table, element };
}
