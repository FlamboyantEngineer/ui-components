// The rich composer's document as Markdown text with token ranges, and back.

import type { Node, Slice } from 'prosemirror-model';
import { requireDefined } from '../../../utils/require-defined.js';
import {
  type MessageComposerMessage,
  type MessageComposerToken,
  orderedMessageTokens,
} from '../composer-message.js';
import {
  composerSchema as schema,
  getPillText,
  type PillAttributes,
  readPillAttributes,
  toPillText,
  toPillToken,
} from './composer-schema.js';

// A fence is three or more backticks; the opening one may name a language, and a run of at least
// as many backticks alone on a line closes it, as in CommonMark.
const openingFence = /^(`{3,})([^`\s]*)$/;
const backtickLine = /^`+$/;
const backtickRun = /`+/g;

/** A fence longer than every run of backticks in `code`, so no line of it closes the block. */
export function toFence(code: string): string {
  // Counted run by run: spreading every run into `Math.max` overflows the argument limit.
  let longest = 0;
  for (const [run] of code.matchAll(backtickRun)) longest = Math.max(longest, run.length);
  return '`'.repeat(Math.max(3, longest + 1));
}

/** Lines of text written one after another, with the tokens placed in them. */
function createWriter() {
  const lines: string[] = [];
  const tokens: MessageComposerToken[] = [];
  let length = 0;
  return {
    /** Starts a line and returns where it starts in the text. */
    line(text: string): number {
      const start = lines.length === 0 ? 0 : length + 1;
      lines.push(text);
      length = start + text.length;
      return start;
    },
    token(token: MessageComposerToken) {
      tokens.push(token);
    },
    finish: (): MessageComposerMessage => ({ text: lines.join('\n'), tokens }),
  };
}

type Writer = ReturnType<typeof createWriter>;

/** A paragraph as one line, its pills as tokens over their text. */
function writeParagraph(writer: Writer, block: Node) {
  let text = '';
  const placed: MessageComposerToken[] = [];
  block.forEach((child) => {
    if (child.isText) {
      text += child.text ?? '';
      return;
    }
    const pillText = getPillText(child);
    const token = toPillToken(readPillAttributes(child));
    placed.push({ ...token, start: text.length, end: text.length + pillText.length });
    text += pillText;
  });
  const start = writer.line(text);
  for (const token of placed) {
    writer.token({ ...token, start: start + token.start, end: start + token.end });
  }
}

/** A code block between fences longer than any run of backticks in its code. */
function writeCodeBlock(writer: Writer, block: Node) {
  const fence = toFence(block.textContent);
  writer.line(`${fence}${String(block.attrs.language ?? '')}`);
  for (const line of block.textContent.split('\n')) writer.line(line);
  writer.line(fence);
}

/** The document as Markdown: a line per paragraph, code blocks in their fences, pills as text. */
export function serializeComposerDocument(doc: Node): MessageComposerMessage {
  const writer = createWriter();
  doc.forEach((block) => {
    if (block.type.spec.code) writeCodeBlock(writer, block);
    else writeParagraph(writer, block);
  });
  return writer.finish();
}

/**
 * Copied content as the text a paste reads back: a line per paragraph and whole code blocks in
 * their fences. Text from within one block, or from part of a code block, goes without fences.
 * `edges` says whether the selection starts and ends at the edges of the blocks it cuts.
 */
export function serializeComposerSlice(
  { content, openStart, openEnd }: Slice,
  edges: { startsBlock: boolean; endsBlock: boolean },
): string {
  if (!content.firstChild?.isTextblock) return content.textBetween(0, content.size, '\n');
  const writer = createWriter();
  const last = content.childCount - 1;
  content.forEach((block, _offset, index) => {
    const isWhole =
      (index > 0 || openStart === 0 || (last > 0 && edges.startsBlock)) &&
      (index < last || openEnd === 0 || (last > 0 && edges.endsBlock));
    if (block.type.spec.code && isWhole) writeCodeBlock(writer, block);
    else writeParagraph(writer, block);
  });
  return writer.finish().text;
}

/** The paragraph for one line, with a pill for each of its tokens, given in order. */
function parseLine(line: string, start: number, tokens: readonly MessageComposerToken[]) {
  const children: Node[] = [];
  let at = 0;
  for (const token of tokens) {
    const offset = token.start - start;
    if (offset < at) continue;
    if (offset > at) children.push(schema.text(line.slice(at, offset)));
    const pill: PillAttributes = toPillToken(token);
    const text = line.slice(offset, token.end - start);
    // The pill keeps the raw text the token covers when it is not the trigger and label.
    const type = token.kind === 'image' ? 'image' : 'pill';
    children.push(schema.node(type, text === toPillText(pill) ? pill : { ...pill, text }));
    at = token.end - start;
  }
  if (at < line.length) children.push(schema.text(line.slice(at)));
  return schema.node('paragraph', null, children);
}

/**
 * Finds closing fences in one pass over the lines in all: each line's longest closing fence
 * after it is known up front, so an opener no line closes is text at once, and a search for the
 * close of one that is closed reads only the lines the code block then takes.
 */
function createFenceFinder(lines: readonly string[]) {
  // The longest run of backticks alone on a line after each line.
  const longestAfter = new Array<number>(lines.length).fill(0);
  for (let index = lines.length - 2; index >= 0; index -= 1) {
    const next = lines[index + 1] ?? '';
    const length = backtickLine.test(next) ? next.length : 0;
    longestAfter[index] = Math.max(length, longestAfter[index + 1] ?? 0);
  }
  /** Where the code block opened at `open` closes, or -1 when it never does. */
  return (open: number): number => {
    const length = openingFence.exec(lines[open] ?? '')?.[1]?.length;
    if (length === undefined || (longestAfter[open] ?? 0) < length) return -1;
    for (let index = open + 1; index < lines.length; index += 1) {
      const line = lines[index] ?? '';
      if (line.length >= length && backtickLine.test(line)) return index;
    }
    return -1;
  };
}

/** Hands out each line's tokens in order, reading the sorted tokens once over all lines. */
function createLineTokens(sorted: readonly MessageComposerToken[]) {
  let next = 0;
  return (start: number, end: number): MessageComposerToken[] => {
    while (next < sorted.length && (sorted[next]?.start ?? 0) < start) next += 1;
    const inside: MessageComposerToken[] = [];
    for (let index = next; index < sorted.length; index += 1) {
      const token = requireDefined(sorted[index]);
      if (token.start > end) break;
      if (token.end <= end) inside.push(token);
    }
    return inside;
  };
}

/**
 * The document for a message: a paragraph per line with pills over its tokens, and a code block
 * for each fenced run of lines. An unclosed fence stays text. It reads the text in linear time:
 * no line is searched again for each opener before it.
 */
export function parseComposerMessage(
  message: MessageComposerMessage,
  format: 'markdown' | 'plain' = 'markdown',
): Node {
  const lines = message.text.split('\n');
  const findClosingFence = format === 'markdown' ? createFenceFinder(lines) : undefined;
  const lineTokens = createLineTokens(orderedMessageTokens(message));
  const blocks: Node[] = [];
  let start = 0;
  for (let index = 0; index < lines.length;) {
    const line = lines[index] ?? '';
    const close = findClosingFence?.(index) ?? -1;
    if (close === -1) {
      blocks.push(parseLine(line, start, lineTokens(start, start + line.length)));
      start += line.length + 1;
      index += 1;
      continue;
    }
    const code = lines.slice(index + 1, close).join('\n');
    const language = openingFence.exec(line)?.[2] ?? '';
    blocks.push(schema.node('codeBlock', { language }, code ? schema.text(code) : undefined));
    start += lines.slice(index, close + 1).join('\n').length + 1;
    index = close + 1;
  }
  return schema.node('doc', null, blocks);
}
