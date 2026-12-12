// Prepares Markdown that is still arriving for the parser: holds back a last line too short to
// read yet and closes the inline syntax the last paragraph leaves open (specs/MARKDOWN.md,
// UIC-MARKDOWN-2.11). Pure text in, text out: the parser stays as it is.

import { taskMarker } from './markdown-containers.js';
import {
  type Fence,
  indentOf,
  isBlank,
  isFenceClose,
  lineContentEnd,
  readFence,
  readListMarker,
  stripBlockquoteMarker,
  stripColumns,
  toBlockLine,
} from './markdown-lines.js';
import { maxContainerDepth } from './markdown-paragraph-state.js';
import { closeStreamingInlines } from './markdown-streaming-inlines.js';

/** Indentation, block quote markers and list markers before a line's content. */
const containerPrefix = /^(?:[ \t]*(?:>|[-+*](?=[ \t])|\d{1,9}[.)](?=[ \t])))*[ \t]*/;

/** A line that starts a block of its own: a list item, a heading or a table row. */
const blockStart = /^[ \t]*(?:(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)|#{1,6}(?:[ \t]|$)|\|)/;

function contentOf(line: string): string {
  return line.replace(containerPrefix, '');
}

/** A block quote or the number of columns that continue a list item. */
type Container = 'quote' | number;

/** Strip only the containers still open. A new marker inside a fence is literal code. */
function continueContainers(line: string, containers: Container[]) {
  let content = toBlockLine(line);
  let depth = 0;
  for (const container of containers) {
    if (container === 'quote') {
      const inner = stripBlockquoteMarker(content);
      if (inner === null) break;
      content = inner;
    } else {
      if (indentOf(content) < container && !isBlank(content)) break;
      content = stripColumns(content, container);
    }
    depth += 1;
  }
  containers.length = depth;
  return content;
}

function openContainers(line: string, containers: Container[]) {
  let content = line;
  while (containers.length < maxContainerDepth) {
    const quote = stripBlockquoteMarker(content);
    if (quote !== null) {
      containers.push('quote');
      content = quote;
    } else {
      const marker = readListMarker(content);
      if (!marker) break;
      containers.push(marker.contentIndent);
      content = marker.content.replace(taskMarker, '');
    }
  }
  return content;
}

/** Whether the last line belongs to a fence, and where its last paragraph can start. */
function scanLines(lines: readonly string[], last: string) {
  let fence: Fence | null = null;
  let lastBlock = 0;
  const containers: Container[] = [];
  for (let index = 0; ; index++) {
    const depth = containers.length;
    const line = continueContainers(lines[index] ?? last, containers);
    if (fence && depth !== containers.length) {
      fence = null;
      lastBlock = index;
    }
    if (index === lines.length) return { fence, lastBlock, line };
    if (fence) {
      if (isFenceClose(line, fence)) {
        fence = null;
        lastBlock = index + 1;
      }
    } else {
      const content = openContainers(line, containers);
      fence = readFence(content);
      if (isBlank(content)) lastBlock = index + 1;
    }
  }
}

/** Inside an open fence, a last line that may yet close it. */
function isPartialFenceClose(line: string, fence: Fence): boolean {
  const marker = /^[ \t\0]{0,3}(`+|~+)[ \t\0]*$/.exec(line)?.[1] ?? '';
  return marker.startsWith(fence.marker.charAt(0)) && marker.length < fence.marker.length;
}

/**
 * A last line that cannot be read yet: an opening fence whose language may be partial, a marker
 * that may become a fence, a list item, a heading, a break or a setext underline, or a table row.
 */
function isPendingLine(line: string): boolean {
  const unprefixed = contentOf(line);
  const content = unprefixed.slice(0, lineContentEnd(unprefixed));
  if (/^(?:`+|~+)/.test(content) && /^(?:`{1,2}|~{1,2}|`{3,}[^`]*|~{3,}[^\n]*)$/.test(content)) {
    return true;
  }
  return (
    /^[-=*_+#~ \t]*$/.test(content) || /^\d{1,9}[.)]?$/.test(content) || content.startsWith('|')
  );
}

const isTableRow = (line: string | undefined) => line?.trimStart().startsWith('|') ?? false;

/** Drops a last table row that has no divider row under it yet. */
function holdBackTableHeader(lines: string[]): string[] {
  return isTableRow(lines.at(-1)) && !isTableRow(lines.at(-2)) ? lines.slice(0, -1) : lines;
}

/** Closes the inline syntax of the last paragraph, list item or heading of the last block. */
function closeLastParagraph(lines: string[], lastBlock: number): string[] {
  const block = lines.slice(lastBlock);
  const startAt = block.findLastIndex((line) => blockStart.test(line));
  const first = startAt === -1 ? 0 : startAt;
  const line = block[first] ?? '';
  const isIndentedCode = !blockStart.test(line) && /^ {4}/.test(line);
  if (block.length === 0 || line.trimStart().startsWith('|') || isIndentedCode) return lines;
  const paragraph = closeStreamingInlines(block.slice(first).join('\n'));
  return [...lines.slice(0, lastBlock + first), paragraph];
}

/**
 * Prepares a streaming source for `parseMarkdown`. Inside an open fence, the code shows as code and
 * a last line that may close the fence waits. Elsewhere a last line that cannot be read yet waits,
 * as does a table row without its divider, and the last paragraph's open inline syntax is closed.
 */
export function prepareStreamingMarkdown(source: string): string {
  const lines = source.split(/\r\n?|\n/);
  const last = lines.pop() ?? '';
  const { fence, lastBlock, line } = scanLines(lines, last);
  if (fence !== null) {
    return isPartialFenceClose(line, fence) ? lines.join('\n') : source;
  }
  const kept = holdBackTableHeader(isPendingLine(last) ? lines : [...lines, last]);
  return closeLastParagraph(kept, lastBlock).join('\n');
}
