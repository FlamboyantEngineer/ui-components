'use client';
import { createElement, Fragment, type ReactNode } from 'react';
import { mapTreeToDepth } from '../../utils/map-tree.js';
import { type MarkupImagePolicy, maxMarkupDepth } from '../../utils/markup.js';
import { isExternalUrl, untrustedImageProps } from '../../utils/safe-url.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { Link } from '../link/link.js';
import {
  ProseTable,
  type ProseTableColumn,
  type ProseTableRow,
} from '../prose-table/prose-table.js';
import { Separator } from '../separator/separator.js';
import { TextMatch } from '../text-match/text-match.js';
import { MarkdownCodeFrame } from './markdown-code-frame.js';
import { markdownHooks as hooks } from './markdown-hooks.js';
import type {
  MarkdownBlock,
  MarkdownImage,
  MarkdownInline,
  MarkdownList,
  MarkdownListItem,
  MarkdownNode,
  MarkdownTable,
} from './markdown-nodes.js';
import type { MarkdownNodePlace, MarkdownRenderNode } from './markdown-place.js';
import { MarkdownTableFrame } from './markdown-table-frame.js';

export interface RenderContext {
  /** The caller's `renderNode`. */
  renderNode: MarkdownRenderNode | undefined;
  headingIdPrefix: string | undefined;
  headingIds: ReadonlySet<string>;
  images: MarkupImagePolicy;
}

/**
 * A node to render, whether it sits directly in an item of a tight list, whether it sits inside a
 * link or a task item's label, and for a top-level block its position in the document, which keys
 * it.
 */
interface RenderEntry extends MarkdownNodePlace {
  node: MarkdownNode;
  isTight: boolean;
  key?: number;
  /** How a table's cells are drawn. Defaults to drawing each of them. */
  drawTable?: DrawTable;
}

/** A table's drawn heading cells and rows. */
export interface TableParts {
  header: readonly ProseTableColumn[];
  rows: readonly ProseTableRow[];
}

type DrawTable = (node: MarkdownTable) => TableParts;

const inlineTypes: ReadonlySet<string> = new Set([
  'text',
  'inlineCode',
  'emphasis',
  'strong',
  'strikethrough',
  'link',
  'image',
  'lineBreak',
]);

/** A task item's label, its first paragraph's inlines, and its other blocks. */
function splitTask(node: MarkdownListItem) {
  const [first, ...rest] = node.children;
  return first?.type === 'paragraph'
    ? { label: first.children, blocks: rest }
    : { label: [], blocks: node.children };
}

/**
 * The entries a node renders its children from. A task item renders its label's inlines in place of
 * its first paragraph, then its other blocks, so every node renders once. A link's content and a
 * task item's label are interactive places, as is everything inside them.
 */
function listChildEntries({
  node,
  isTight,
  isInteractive,
}: RenderEntry): RenderEntry[] | undefined {
  if (!('children' in node)) return undefined;
  if (node.type === 'list') {
    return node.children.map((item) => ({ node: item, isTight: node.tight, isInteractive }));
  }
  if (node.type !== 'listItem') {
    const inside = isInteractive || node.type === 'link';
    return node.children.map((child) => ({ node: child, isTight: false, isInteractive: inside }));
  }
  if (node.checked === null) {
    return node.children.map((child) => ({ node: child, isTight, isInteractive }));
  }
  const { label, blocks } = splitTask(node);
  return [
    ...label.map((child) => ({ node: child, isTight, isInteractive: true })),
    ...blocks.map((child) => ({ node: child, isTight, isInteractive })),
  ];
}

function renderEntries(
  entries: RenderEntry[],
  context: RenderContext,
  maxDepth = maxMarkupDepth,
): ReactNode[] {
  return mapTreeToDepth<RenderEntry, ReactNode>(entries, {
    getChildren: listChildEntries,
    transform: (entry, children, index) => (
      <Fragment key={entry.key ?? index}>{renderNode(entry, children, context)}</Fragment>
    ),
    maxDepth,
  });
}

/** Renders nodes from the leaves up, without recursion, so deep nesting cannot overflow the stack. */
export function renderMarkdownNodes(
  nodes: readonly MarkdownNode[],
  context: RenderContext,
): ReactNode[] {
  return renderEntries(
    nodes.map((node) => ({ node, isTight: false, isInteractive: false })),
    context,
  );
}

/** The element of a document's top-level block, keyed by its position. */
export function renderMarkdownBlock(
  block: MarkdownBlock,
  index: number,
  context: RenderContext,
): ReactNode {
  return renderEntries(
    [{ node: block, isTight: false, isInteractive: false, key: index }],
    context,
  )[0];
}

/** The element of one item of a top-level list, keyed by its position in the list. */
export function renderMarkdownItem(
  item: MarkdownListItem,
  { part, list }: { part: number; list: MarkdownList },
  context: RenderContext,
): ReactNode {
  const entry = { node: item, isTight: list.tight, isInteractive: false, key: part };
  return renderEntries([entry], context, maxMarkupDepth - 1)[0];
}

/** The element `renderMarkdownBlock` gives a list or table, from items or rows drawn before. */
export function assembleMarkdownBlock(
  {
    node,
    index,
    drawTable,
  }: { node: MarkdownList | MarkdownTable; index: number } & Required<
    Pick<RenderEntry, 'drawTable'>
  >,
  items: ReactNode[],
  context: RenderContext,
): ReactNode {
  const entry = { node, isTight: false, isInteractive: false, drawTable };
  return <Fragment key={index}>{renderNode(entry, items, context)}</Fragment>;
}

function renderNode(entry: RenderEntry, mapped: ReactNode[], context: RenderContext): ReactNode {
  const { node } = entry;
  const children = 'children' in node ? mapped : null;
  const custom = context.renderNode?.(node, children, { isInteractive: entry.isInteractive });
  if (custom !== undefined) return custom;
  return isInline(node)
    ? renderInline(node, children, { context, isInteractive: entry.isInteractive })
    : renderBlock({ ...entry, node }, mapped, context);
}

function isInline(node: MarkdownNode): node is MarkdownInline {
  return inlineTypes.has(node.type);
}

/** The fragment percent-decoded once, or as written when its escapes are malformed. */
function decodeFragment(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

/**
 * The heading id a fragment names: as written or percent-decoded once, compared as is and with
 * the accents folded the way heading slugs fold them.
 */
function findHeadingId(fragment: string, ids: ReadonlySet<string>): string | undefined {
  for (const candidate of new Set([fragment, decodeFragment(fragment)])) {
    const folded = candidate.normalize('NFKD').replaceAll(/\p{M}/gu, '');
    if (ids.has(candidate)) return candidate;
    if (ids.has(folded)) return folded;
  }
  return undefined;
}

/** A link to a heading of the document follows the heading's prefixed id. */
function resolveHref(href: string, context: RenderContext): string {
  const { headingIdPrefix } = context;
  if (headingIdPrefix === undefined || !href.startsWith('#')) return href;
  const id = findHeadingId(href.slice(1), context.headingIds);
  return id === undefined ? href : `#${headingIdPrefix}${id}`;
}

/**
 * An image: loaded from its source, or with the `link` policy a link to the source named by its
 * text (the address where it has none), as plain text inside another link.
 */
function renderImage(node: MarkdownImage, context: RenderContext, isInteractive: boolean) {
  if (context.images === 'show') {
    return (
      <img
        {...hooks.slot('image')}
        {...untrustedImageProps}
        src={node.src}
        alt={node.alt}
        title={node.title || undefined}
      />
    );
  }
  const text = node.alt || node.src;
  if (isInteractive) return <span {...hooks.slot('image-link')}>{text}</span>;
  return (
    <Link
      className={hooks.slotClass('image-link')}
      href={node.src}
      isExternal={isExternalUrl(node.src)}
      title={node.title || undefined}
    >
      {text}
    </Link>
  );
}

function renderInline(
  node: MarkdownInline,
  children: ReactNode,
  { context, isInteractive }: { context: RenderContext; isInteractive: boolean },
) {
  switch (node.type) {
    case 'text':
      return <TextMatch>{node.text}</TextMatch>;
    case 'inlineCode':
      return (
        <code {...hooks.slot('code')} dir="ltr">
          <TextMatch>{node.text}</TextMatch>
        </code>
      );
    case 'emphasis':
      return <em>{children}</em>;
    case 'strong':
      return <strong>{children}</strong>;
    case 'strikethrough':
      return <del>{children}</del>;
    case 'link':
      if (isInteractive) return children;
      return (
        <Link
          href={resolveHref(node.href, context)}
          isExternal={isExternalUrl(node.href)}
          title={node.title || undefined}
        >
          {children}
        </Link>
      );
    case 'image':
      return renderImage(node, context, isInteractive);
    case 'lineBreak':
      return <br />;
  }
}

export function renderTableHeader(node: MarkdownTable, context: RenderContext): ProseTableColumn[] {
  return node.header.map((cell, column) => ({
    id: String(column),
    content: renderMarkdownNodes(cell, context),
    align: node.align[column] ?? undefined,
  }));
}

export function renderTableRow(
  row: MarkdownTable['rows'][number],
  index: number,
  context: RenderContext,
): ProseTableRow {
  return {
    id: String(index),
    cells: row.map((cell, column) => ({
      id: String(column),
      content: renderMarkdownNodes(cell, context),
    })),
  };
}

/** A task item: a read-only checkbox labelled by the item's first paragraph, then the rest. */
function renderTask(node: MarkdownListItem, checked: boolean, children: ReactNode[]) {
  const labelLength = splitTask(node).label.length;
  return (
    <li {...hooks.slot('task')}>
      <Checkbox size="sm" isReadOnly isSelected={checked}>
        {children.slice(0, labelLength)}
      </Checkbox>
      {children.slice(labelLength)}
    </li>
  );
}

type BlockEntry = Pick<RenderEntry, 'isTight' | 'drawTable'> & {
  node: Exclude<MarkdownNode, MarkdownInline>;
};

function renderBlock(
  { node, isTight, drawTable }: BlockEntry,
  children: ReactNode[],
  context: RenderContext,
) {
  switch (node.type) {
    case 'heading': {
      const { headingIdPrefix } = context;
      const id = headingIdPrefix === undefined ? undefined : headingIdPrefix + node.id;
      return createElement(`h${node.level}`, { id }, children);
    }
    case 'paragraph':
      return isTight ? children : <p>{children}</p>;
    case 'codeBlock':
      return (
        <MarkdownCodeFrame language={node.language}>
          <TextMatch>{node.text}</TextMatch>
        </MarkdownCodeFrame>
      );
    case 'blockquote':
      return <blockquote>{children}</blockquote>;
    case 'list':
      if (!node.ordered) return <ul>{children}</ul>;
      return <ol start={node.start === 1 ? undefined : node.start}>{children}</ol>;
    case 'listItem':
      return node.checked === null ? <li>{children}</li> : renderTask(node, node.checked, children);
    case 'table': {
      const { header, rows } = drawTable?.(node) ?? {
        header: renderTableHeader(node, context),
        rows: node.rows.map((row, index) => renderTableRow(row, index, context)),
      };
      return (
        <MarkdownTableFrame>
          <ProseTable header={header} rows={rows} />
        </MarkdownTableFrame>
      );
    }
    case 'thematicBreak':
      return <Separator />;
  }
}
