// The words of a Markdown tree, without their formatting (specs/MARKDOWN.md, specs/CHAT.md).

import { walkTree } from '../../utils/walk-tree.js';
import type { MarkdownNode } from './markdown-nodes.js';

/** The nodes inside a node, a table's cells row by row; undefined for a node that holds none. */
export function listMarkdownChildren(node: MarkdownNode): readonly MarkdownNode[] | undefined {
  if ('children' in node) return node.children;
  return node.type === 'table'
    ? [...node.header.flat(), ...node.rows.flatMap((row) => row.flat())]
    : undefined;
}

/** Inline nodes whose words run on into the text around them, with no space between. */
const runningTypes: ReadonlySet<string> = new Set(['emphasis', 'strong', 'strikethrough', 'link']);

/** The words a node adds itself, besides those of the nodes inside it. */
function readOwnWords(node: MarkdownNode): string {
  switch (node.type) {
    case 'text':
    case 'inlineCode':
    case 'codeBlock':
      return node.text;
    case 'image':
      return node.alt;
    case 'table':
      return ` ${[node.header, ...node.rows].flat().map(readMarkdownWords).join(' ')} `;
    default:
      return runningTypes.has(node.type) ? '' : ' ';
  }
}

/** The nodes to read after a node's own words, which hold a table's cells already. */
function listUnreadChildren(node: MarkdownNode): readonly MarkdownNode[] | undefined {
  return 'children' in node ? node.children : undefined;
}

/**
 * The words of Markdown nodes on one line: their text, code and image alt text, a space between
 * blocks and table cells.
 */
export function readMarkdownWords(nodes: readonly MarkdownNode[]): string {
  const words: string[] = [];
  for (const node of walkTree<MarkdownNode>(nodes, listUnreadChildren))
    words.push(readOwnWords(node));
  return words.join('').replaceAll(/\s+/g, ' ').trim();
}
