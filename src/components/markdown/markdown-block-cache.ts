'use client';
import { type ReactNode, useState } from 'react';
import { type DrawnParts, drawBlockParts, type IsStale } from './markdown-block-parts.js';
import type { MarkdownBlock } from './markdown-nodes.js';
import { type RenderContext, renderMarkdownBlock } from './markdown-render.js';
import { holdsFragmentLink, signMarkdownNode } from './markdown-signature.js';

interface BlockCache {
  blocks: readonly MarkdownBlock[];
  context: RenderContext;
  isStreaming: boolean;
  /** Elements by block. */
  elements: Map<MarkdownBlock, ReactNode>;
  /** While streaming, elements of the blocks parsed afresh, by position and signature. */
  signed: Map<string, ReactNode>;
  /** While streaming, the lists and tables parsed afresh, by position, with their items and rows. */
  parts: Map<number, DrawnParts>;
  rendered: ReactNode[];
}

/** Whether two contexts render alike apart from their heading ids. */
const isSameRendering = (previous: RenderContext, context: RenderContext) =>
  previous.renderNode === context.renderNode &&
  previous.headingIdPrefix === context.headingIdPrefix &&
  previous.images === context.images;

/**
 * The elements of the document's top-level blocks. A block the previous render drew in the same
 * rendering context reuses its element, so React skips it and `renderNode` is not called for its
 * nodes again: the same block object, or while streaming, a block of the same content at the same
 * position. A list or table that grew reuses its items and rows the same way, one by one. Only
 * blocks parsed afresh are signed, so the settled start of a stream costs nothing.
 */
export function useMarkdownBlocks(
  blocks: readonly MarkdownBlock[],
  context: RenderContext,
  isStreaming: boolean,
): ReactNode[] {
  const [kept, setKept] = useState<BlockCache | null>(null);
  if (kept?.blocks === blocks && kept.context === context && kept.isStreaming === isStreaming) {
    return kept.rendered;
  }
  const next = renderBlocks({ blocks, context, isStreaming }, kept);
  setKept(next);
  return next.rendered;
}

/** The elements of the blocks, reusing the previous render's where its context still holds. */
function renderBlocks(
  { blocks, context, isStreaming }: Pick<BlockCache, 'blocks' | 'context' | 'isStreaming'>,
  previous: BlockCache | null,
): BlockCache {
  const reusable =
    previous && isSameRendering(previous.context, context) && previous.isStreaming === isStreaming
      ? previous
      : undefined;
  // New heading ids change only the blocks that link to a fragment.
  const idsChanged = reusable !== undefined && reusable.context.headingIds !== context.headingIds;
  const isStale: IsStale = (part) => idsChanged && holdsFragmentLink(part);
  const elements = new Map<MarkdownBlock, ReactNode>();
  const signed = new Map<string, ReactNode>();
  const parts = new Map<number, DrawnParts>();
  const rendered = blocks.map((block, index) => {
    let element: ReactNode;
    if (reusable?.elements.has(block) && !isStale(block)) {
      element = reusable.elements.get(block);
    } else if (isStreaming && (block.type === 'list' || block.type === 'table')) {
      const drawn = drawBlockParts(block, { index, context, isStale }, reusable?.parts.get(index));
      parts.set(index, drawn);
      element = drawn.element;
    } else if (isStreaming && !isStale(block)) {
      const key = `${index}:${signMarkdownNode(block)}`;
      element = reusable?.signed.has(key)
        ? reusable.signed.get(key)
        : renderMarkdownBlock(block, index, context);
      signed.set(key, element);
    } else {
      element = renderMarkdownBlock(block, index, context);
    }
    elements.set(block, element);
    return element;
  });
  return { blocks, context, isStreaming, elements, signed, parts, rendered };
}
