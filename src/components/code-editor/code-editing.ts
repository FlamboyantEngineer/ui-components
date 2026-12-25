// Text edits a code editor makes for its keys: indentation, line breaks and bracket pairs. Each
// function reads the text and the selection and returns the edit to apply, or `null` for none.

import { findLineStart } from '../../utils/find-line-start.js';

/** A selection in the source, as text offsets; `start === end` is a caret. */
export interface CodeSelection {
  start: number;
  end: number;
}

/** Replaces `start` to `end` with `text`, then selects `selection`. */
export interface CodeEdit {
  start: number;
  end: number;
  text: string;
  selection: CodeSelection;
}

const openers = new Map<string, string>([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);

const quotes = new Set(['"', "'", '`']);

const closers = new Set([')', ']', '}']);

/** Whether typing `key` may insert its partner or step over one. */
export function isPairKey(key: string): boolean {
  return openers.has(key) || closers.has(key) || quotes.has(key);
}

/** Characters before which an opening bracket or quote gets its partner. */
const pairFollower = /^(?:$|[\s)\]},;:])/;

/** Checks immediately before the UTF-16 caret, including a letter's combining marks. */
const afterWordCharacter = /(?<=[\p{L}\p{Nd}_$]\p{M}*)/uy;

function lineEndAt(value: string, offset: number): number {
  const end = value.indexOf('\n', offset);
  return end === -1 ? value.length : end;
}

function leadingSpace(line: string): string {
  return /^[ \t]*/.exec(line)?.[0] ?? '';
}

/** The lines a selection touches: a selection ending at a line start leaves that line out. */
function selectedLines(value: string, { start, end }: CodeSelection) {
  const last = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const from = findLineStart(value, start);
  const to = lineEndAt(value, last);
  return { from, to, lines: value.slice(from, to).split('\n') };
}

/** How many leading characters of `line` one outdent removes: a tab, or up to `size` spaces. */
function outdentWidth(line: string, size: number): number {
  if (line.startsWith('\t')) return 1;
  return Math.min(size, /^ */.exec(line)?.[0].length ?? 0);
}

/** Shift+Tab: removes one level of indentation from each line the selection touches. */
export function outdentSelection(
  value: string,
  selection: CodeSelection,
  size: number,
): CodeEdit | null {
  const { from, to, lines } = selectedLines(value, selection);
  const widths = lines.map((line) => outdentWidth(line, size));
  if (widths.every((width) => width === 0)) return null;
  const text = lines.map((line, index) => line.slice(widths[index])).join('\n');
  const first = Math.min(widths[0] ?? 0, selection.start - from);
  const last = lines.length - 1;
  const lastStart = to - (lines[last]?.length ?? 0);
  const afterEnd = Math.max(0, (widths[last] ?? 0) - (selection.end - lastStart));
  return {
    start: from,
    end: to,
    text,
    selection: {
      start: selection.start - first,
      end: selection.end - (to - from - text.length) + afterEnd,
    },
  };
}

/** The columns between two stops of a tab character, as the stylesheet's `tab-size` draws it. */
const tabWidth = 2;

/** The column `text`, the start of a line, reaches: a tab goes on to the next tab stop. */
function columnAfter(text: string): number {
  let column = 0;
  for (const character of text.split('')) {
    column += character === '\t' ? tabWidth - (column % tabWidth) : 1;
  }
  return column;
}

/**
 * Tab: a caret or selection within one line takes spaces up to the next indentation stop; a
 * selection across lines indents each line with text it touches by one level.
 */
export function indentSelection(value: string, selection: CodeSelection, size: number): CodeEdit {
  if (!value.slice(selection.start, selection.end).includes('\n')) {
    const lineStart = findLineStart(value, selection.start);
    const column = columnAfter(value.slice(lineStart, selection.start));
    const text = ' '.repeat(size - (column % size));
    const caret = selection.start + text.length;
    return { ...selection, text, selection: { start: caret, end: caret } };
  }
  const { from, to, lines } = selectedLines(value, selection);
  const unit = ' '.repeat(size);
  const text = lines.map((line) => (line.trim() ? unit + line : line)).join('\n');
  return {
    start: from,
    end: to,
    text,
    selection: {
      start:
        selection.start === from || !lines[0]?.trim() ? selection.start : selection.start + size,
      end: selection.end + text.length - (to - from),
    },
  };
}

/**
 * Enter: the new line keeps the indentation of the current one, one level more after an opening
 * bracket, and a closing bracket right after the caret moves to a line of its own.
 */
export function breakLine(value: string, selection: CodeSelection, size: number): CodeEdit {
  const lineStart = findLineStart(value, selection.start);
  const indentation = leadingSpace(value.slice(lineStart, selection.start));
  const before = value.slice(lineStart, selection.start).trimEnd().at(-1) ?? '';
  const rest = value.slice(selection.end, lineEndAt(value, selection.end));
  const after = rest.trimStart();
  const opens = openers.has(before);
  const inner = opens ? indentation + ' '.repeat(size) : indentation;
  const closes = opens && after.startsWith(openers.get(before) ?? '');
  const text = `\n${inner}${closes ? `\n${indentation}` : ''}`;
  const caret = selection.start + 1 + inner.length;
  // The space before the bracket goes, so it stands at the indentation.
  const end = closes ? selection.end + rest.length - after.length : selection.end;
  return { start: selection.start, end, text, selection: { start: caret, end: caret } };
}

/** Whether typing `character` inserts its partner: a bracket or quote before space or a closer. */
function canPair(value: string, selection: CodeSelection, character: string): boolean {
  if (!pairFollower.test(value.slice(selection.end))) return false;
  if (!quotes.has(character)) return true;
  afterWordCharacter.lastIndex = selection.start;
  return !afterWordCharacter.test(value);
}

/**
 * An opening bracket or quote typed over a selection wraps it; typed at a caret before space or a
 * closer, it inserts its partner too and leaves the caret between them.
 */
export function insertPair(
  value: string,
  selection: CodeSelection,
  character: string,
): CodeEdit | null {
  const partner = openers.get(character) ?? (quotes.has(character) ? character : undefined);
  if (partner === undefined) return null;
  const selected = value.slice(selection.start, selection.end);
  if (!selected && !canPair(value, selection, character)) return null;
  const start = selection.start + 1;
  return {
    ...selection,
    text: `${character}${selected}${partner}`,
    selection: { start, end: start + selected.length },
  };
}

/** Typing the closer that already follows the caret steps over it. */
export function skipCloser(
  value: string,
  selection: CodeSelection,
  character: string,
): CodeEdit | null {
  const isCloser = closers.has(character) || quotes.has(character);
  if (!isCloser || selection.start !== selection.end || value[selection.end] !== character) {
    return null;
  }
  const caret = selection.end + 1;
  return { start: caret, end: caret, text: '', selection: { start: caret, end: caret } };
}

/** Backspace between an empty bracket or quote pair deletes both. */
export function deletePair(value: string, selection: CodeSelection): CodeEdit | null {
  if (selection.start !== selection.end || selection.start === 0) return null;
  const before = value[selection.start - 1] ?? '';
  const partner = openers.get(before) ?? (quotes.has(before) ? before : undefined);
  if (partner === undefined || value[selection.start] !== partner) return null;
  const caret = selection.start - 1;
  return {
    start: caret,
    end: selection.start + 1,
    text: '',
    selection: { start: caret, end: caret },
  };
}

/** The leading spaces and tabs of the line holding `offset`. */
export function indentationAt(value: string, offset: number): string {
  return leadingSpace(value.slice(findLineStart(value, offset)));
}

/** Native textarea values count CRLF and CR as one LF, including in selections and input events. */
export function normalizeCodeSource(value: string): string {
  return value.replaceAll(/\r\n?/g, '\n');
}
