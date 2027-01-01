// A dependency-free Markdown parser: CommonMark's blocks and inlines plus tables, task lists and
// strikethrough, read into a plain, frozen tree (specs/MARKDOWN.md). It never touches the DOM.

import { requireDefined } from '../../utils/require-defined.js';
import {
  type BlockContext,
  type BlockReader,
  readAtx,
  readFencedCode,
  readIndentedCode,
  readParagraph,
  readTable,
  readThematicBreak,
  tablePaddingFloor,
} from './markdown-blocks.js';
import { readBlockquote, readList } from './markdown-containers.js';
import { createHeadingIdAllocator, toPlainText } from './markdown-headings.js';
import {
  type MarkdownInlineOptions,
  type MarkdownParseOptions,
  parseMarkdownInlines,
} from './markdown-inlines.js';
import { isBlank, toBlockLine } from './markdown-lines.js';
import type { MarkdownBlock, MarkdownDocument } from './markdown-nodes.js';

interface BlockFrame {
  lines: readonly string[];
  index: number;
  blocks: MarkdownBlock[];
  /** How many containers hold these lines. */
  depth: number;
}

/** Block readers in the order they are tried; the paragraph reader takes any other line. */
const blockReaders: readonly BlockReader[] = [
  readFencedCode,
  readAtx,
  readThematicBreak,
  readBlockquote,
  readList,
  readIndentedCode,
  readTable,
  readParagraph,
];

function queueBlocks(
  frames: BlockFrame[],
  lines: readonly string[],
  depth: number,
): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  frames.push({ lines, blocks, index: 0, depth });
  return blocks;
}

function readBlocks(frames: BlockFrame[], context: BlockContext) {
  while (frames.length > 0) {
    const frame = requireDefined(frames.at(-1));
    const { lines } = frame;
    if (frame.index >= lines.length) {
      frames.pop();
      continue;
    }
    if (isBlank(lines[frame.index] ?? '')) {
      frame.index += 1;
      continue;
    }
    const queuedAt = frames.length;
    context.depth = frame.depth;
    for (const read of blockReaders) {
      const result = read(lines, frame.index, context);
      if (!result) continue;
      if (result.block) frame.blocks.push(result.block);
      frame.index = result.next;
      break;
    }
    // A list queues several items together: parse them in source order before resuming the parent.
    for (let first = queuedAt, last = frames.length - 1; first < last; first += 1, last -= 1) {
      const swap = requireDefined(frames[first]);
      frames[first] = requireDefined(frames[last]);
      frames[last] = swap;
    }
  }
}

function deepFreeze<T>(value: T): T {
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const item = pending.pop();
    if (typeof item !== 'object' || item === null || Object.isFrozen(item)) continue;
    Object.freeze(item);
    for (const child of Object.values(item)) pending.push(child);
  }
  return value;
}

/** Top-level blocks and the heading ids they hand out, from a document or a piece of one. */
interface ParsedBlocks {
  blocks: readonly MarkdownBlock[];
  headingIds: readonly string[];
}

/**
 * Parses Markdown into frozen top-level blocks, giving headings slug ids that none of `takenIds`
 * (the ids of the blocks before them) already holds.
 */
export function parseMarkdownBlocks(
  source: string,
  takenIds: readonly string[] = [],
  options: MarkdownInlineOptions = {},
): ParsedBlocks {
  const lines = source.split(/\r\n?|\n/).map(toBlockLine);
  const frames: BlockFrame[] = [];
  const context: BlockContext = {
    tokens: options.tokens,
    definitions: new Map(),
    inlines: [],
    headings: [],
    parseBlocks: (inner) => queueBlocks(frames, inner, context.depth + 1),
    depth: 0,
    tablePaddingLeft: Math.max(source.length, tablePaddingFloor),
  };
  const blocks = queueBlocks(frames, lines, 0);
  readBlocks(frames, context);
  for (const { target, text } of context.inlines) {
    for (const inline of parseMarkdownInlines(text, context.definitions, options))
      target.push(inline);
  }
  const allocateId = createHeadingIdAllocator(takenIds);
  for (const heading of context.headings) heading.id = allocateId(toPlainText(heading.children));
  return { blocks: deepFreeze(blocks), headingIds: context.headings.map((heading) => heading.id) };
}

/**
 * Parses Markdown into a frozen document tree. Raw HTML is not interpreted: it stays text. Links
 * and images with an unsafe URL keep only their text. Headings get unique slug ids. `options` makes
 * written web addresses links and keeps links of the host's own schemes.
 */
export function parseMarkdown(source: string, options?: MarkdownParseOptions): MarkdownDocument {
  const { blocks } = parseMarkdownBlocks(source, [], options);
  return Object.freeze({ type: 'document', children: blocks });
}
