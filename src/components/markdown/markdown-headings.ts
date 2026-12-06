// Heading ids and the outline of a parsed Markdown document (specs/MARKDOWN.md).

import { walkTree } from '../../utils/walk-tree.js';
import type { OutlineHeading } from '../outline/outline.js';
import type {
  MarkdownBlock,
  MarkdownDocument,
  MarkdownInline,
  MarkdownListItem,
} from './markdown-nodes.js';

/** The text inline nodes read as: link and emphasis text, code, image alt text. */
export function toPlainText(nodes: readonly MarkdownInline[]): string {
  const text: string[] = [];
  for (const node of walkTree(nodes, (item) => ('children' in item ? item.children : undefined))) {
    if ('children' in node) continue;
    if (node.type === 'image') text.push(node.alt);
    else text.push(node.type === 'lineBreak' ? ' ' : node.text);
  }
  return text.join('');
}

/** Lower case, accents folded, every run of other characters than letters and digits a hyphen. */
function slugifyHeading(text: string): string {
  const slug = text
    .normalize('NFKD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, '-')
    .replaceAll(/^-+|-+$/g, '');
  return slug || 'section';
}

/**
 * Hands out heading slugs, suffixing repeats `-2`, `-3`, … so they stay unique in a document whose
 * earlier headings hold `takenIds`.
 */
export function createHeadingIdAllocator(
  takenIds: readonly string[] = [],
): (text: string) => string {
  const used = new Set(takenIds);
  const nextSuffix = new Map<string, number>();
  return (text) => {
    const base = slugifyHeading(text);
    let id = base;
    let count = nextSuffix.get(base) ?? 2;
    while (used.has(id)) id = `${base}-${count++}`;
    nextSuffix.set(base, count);
    used.add(id);
    return id;
  };
}

const blockChildren = (node: MarkdownBlock | MarkdownListItem) =>
  node.type === 'blockquote' || node.type === 'list' || node.type === 'listItem'
    ? node.children
    : undefined;

/**
 * The document's headings in order, as `Outline` takes them, with ids carrying the same
 * `headingIdPrefix` the `Markdown` that renders the document uses.
 */
export function listMarkdownHeadings(
  document: MarkdownDocument,
  headingIdPrefix = '',
): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  for (const block of walkTree<MarkdownBlock | MarkdownListItem>(
    document.children,
    blockChildren,
  )) {
    if (block.type !== 'heading') continue;
    headings.push({
      id: headingIdPrefix + block.id,
      label: toPlainText(block.children),
      level: block.level,
    });
  }
  return headings;
}
