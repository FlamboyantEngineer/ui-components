// Parses a Markdown source that keeps growing without parsing its settled start again
// (specs/MARKDOWN.md, UIC-MARKDOWN-2.12): the blocks before the last place where a new top-level
// block must start stay as they were parsed, and only the source after it is parsed again.

import type { MarkdownParseOptions } from './markdown-inlines.js';
import {
  type Fence,
  isBlank,
  isFenceClose,
  readFence,
  readListMarker,
  toBlockLine,
} from './markdown-lines.js';
import type { MarkdownBlock, MarkdownDocument } from './markdown-nodes.js';
import { parseMarkdownBlocks } from './parse-markdown.js';

/** A parse of a growing source, which the next, longer source continues. */
export interface StreamingMarkdownParse {
  document: MarkdownDocument;
  /** The start of the source whose blocks are settled. */
  settled: string;
  /** The whole line that established the settled boundary, including its line ending. */
  boundaryLine: string;
  settledBlocks: readonly MarkdownBlock[];
  settledHeadingIds: readonly string[];
}

/**
 * A line no open block can take after a blank line: it starts in the first column and cannot
 * continue a list, a block quote or indented code, open a fence or define a link.
 */
const freshStart = /^[\p{L}\p{N}#|!(]/u;

/**
 * A line that may start a link reference definition, inside block quotes and list items too.
 * Definitions can change the blocks before them, so a source with one is parsed whole; text such
 * as `x[0]:` inside a line does not match.
 */
// Each character of the prefix has one reading (a space, a tab or `>`, else a marker before a space),
// so a line of many markers that defines nothing is given up in one pass.
const definitionStart =
  /^(?:[ \t>]|(?:[-+*]|\d{1,9}[.)])(?=[ \t]))*\[(?:[^\\[\]\r\n]|\\.){1,999}\]:/mu;

/** A paragraph that only the end of a source can reach; it stays out of an unclosed fence. */
const sentinel = '﷐';

/**
 * The offset of the last line that must start a new top-level block, a whole line with more after
 * it, at or after `from`: a fresh start after a blank line, outside any fence a plain reading of
 * the lines sees. `from` when there is none.
 */
function findSettledEnd(source: string, from: number): number {
  let end = from;
  let fence: Fence | null = null;
  let previousBlank = false;
  let start = from;
  while (start < source.length) {
    const lineEnd = source.indexOf('\n', start);
    if (lineEnd === -1) break;
    const line = toBlockLine(source.slice(start, lineEnd));
    if (fence) {
      if (isFenceClose(line, fence)) fence = null;
    } else {
      if (previousBlank && freshStart.test(line) && !readListMarker(line)) end = start;
      fence = readFence(line);
    }
    previousBlank = isBlank(line);
    start = lineEnd + 1;
  }
  return end;
}

/**
 * The blocks of `source`, a run of whole lines that ends with a blank line, when they settle: no
 * block of theirs, such as a fence a list item left open, would take the lines that follow.
 */
function parseSettledBlocks(
  source: string,
  takenIds: readonly string[],
  options: MarkdownParseOptions | undefined,
) {
  const { blocks, headingIds } = parseMarkdownBlocks(`${source}${sentinel}`, takenIds, options);
  const last = blocks.at(-1);
  const isClosed =
    last?.type === 'paragraph' &&
    last.children.length === 1 &&
    last.children[0]?.type === 'text' &&
    last.children[0].text === sentinel;
  return isClosed ? { blocks: blocks.slice(0, -1), headingIds } : null;
}

function createParse(
  source: string,
  settled: Omit<StreamingMarkdownParse, 'document'>,
  options: MarkdownParseOptions | undefined,
): StreamingMarkdownParse {
  const ids = settled.settledHeadingIds;
  const rest = source.slice(settled.settled.length);
  const tail = parseMarkdownBlocks(rest, ids, options).blocks;
  const children = Object.freeze([...settled.settledBlocks, ...tail]);
  return { ...settled, document: Object.freeze({ type: 'document', children }) };
}

/**
 * Parses `source` as `parseMarkdown` does, reusing the settled blocks of `previous` when `source`
 * continues its source. Line endings are read as `\n`. A source with a line that may start a link
 * reference definition, which can change what came before, is parsed whole.
 */
export function parseStreamingMarkdown(
  rawSource: string,
  previous: StreamingMarkdownParse | null,
  options?: MarkdownParseOptions,
): StreamingMarkdownParse {
  const empty = { settled: '', boundaryLine: '', settledBlocks: [], settledHeadingIds: [] };
  // A lone `\r` and `\r\n` each end one line, so a source read in pieces keeps its prefix.
  const source = rawSource.includes('\r') ? rawSource.replaceAll(/\r\n?/g, '\n') : rawSource;
  if (definitionStart.test(source)) return createParse(source, empty, options);
  // A replacement can keep the prefix but turn the following paragraph into another list item.
  const base =
    previous &&
    source.startsWith(previous.settled) &&
    source.startsWith(previous.boundaryLine, previous.settled.length)
      ? previous
      : empty;
  const end = findSettledEnd(source, base.settled.length);
  if (end === base.settled.length) return createParse(source, base, options);
  const added = parseSettledBlocks(
    source.slice(base.settled.length, end),
    base.settledHeadingIds,
    options,
  );
  if (!added) return createParse(source, base, options);
  return createParse(
    source,
    {
      settled: source.slice(0, end),
      boundaryLine: source.slice(end, source.indexOf('\n', end) + 1),
      settledBlocks: [...base.settledBlocks, ...added.blocks],
      settledHeadingIds: [...base.settledHeadingIds, ...added.headingIds],
    },
    options,
  );
}
