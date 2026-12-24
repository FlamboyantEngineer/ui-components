// The highlighted copy line by line: each line keeps its key and its token list while its text and
// tokens stay, so an edit draws again only the lines it changed.

import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { CodeToken } from './code-layers.js';
import { lastAtOrBefore } from './code-scan.js';
import type { CodeDecorations } from './code-segments.js';

/** A source line as the highlighted copy draws it, without its line break. */
export interface CodeLine {
  /** Stays while the line stays, also when lines above it are added or removed. */
  key: number;
  text: string;
  /** The tokens cut at the line's ends; the same list while they stay the same. */
  tokens: readonly CodeToken[];
}

/** The decorations of one line, at offsets counted from its start. */
export type CodeLineDecorations = CodeDecorations;

/** The decorations of a line that has none, the same each time. */
export const noLineDecorations: CodeLineDecorations = {
  marks: [],
  matches: [],
  brackets: [],
  caret: null,
};

/** The tokens cut at every line break, one list per line, without the breaks. */
export function splitTokenLines(tokens: readonly CodeToken[]): CodeToken[][] {
  const lines: CodeToken[][] = [[]];
  for (const { text, type } of tokens) {
    const pieces = text.split('\n');
    pieces.forEach((piece, index) => {
      if (index > 0) lines.push([]);
      if (piece) requireDefined(lines.at(-1)).push(type ? { text: piece, type } : { text: piece });
    });
  }
  return lines;
}

function sameTokens(a: readonly CodeToken[], b: readonly CodeToken[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((token, index) => {
    const other = b[index];
    return other?.text === token.text && (other.type ?? null) === (token.type ?? null);
  });
}

/** Counts the lines `a` and `b` share at their start and, after those, at their end. */
function countShared(a: readonly CodeLine[], b: readonly string[]) {
  const limit = Math.min(a.length, b.length);
  let start = 0;
  while (start < limit && a[start]?.text === b[start]) start += 1;
  let end = 0;
  while (end < limit - start && a[a.length - 1 - end]?.text === b[b.length - 1 - end]) end += 1;
  return { start, end };
}

/** Makes keys for lines that did not exist before. */
export interface CodeLineKeys {
  next: number;
}

/**
 * The new lines, keeping the key of each line that stays: the lines before and after the edit by
 * place, and the edited ones in order. A line keeps its token list, and its whole record, while
 * they are the same.
 */
export function updateCodeLines(
  previous: readonly CodeLine[],
  next: { texts: readonly string[]; tokens: ReadonlyArray<readonly CodeToken[]> },
  keys: CodeLineKeys,
): CodeLine[] {
  const { texts, tokens } = next;
  const shared = countShared(previous, texts);
  const shift = previous.length - texts.length;
  return texts.map((text, index) => {
    const isAfter = index >= texts.length - shared.end;
    const old = previous[isAfter ? index + shift : index];
    const isEdited = !isAfter && index >= shared.start;
    const isKept = old !== undefined && (!isEdited || index < previous.length - shared.end);
    const lineTokens = tokens[index] ?? [];
    if (!isKept || !old) return { key: keys.next++, text, tokens: lineTokens };
    const same = sameTokens(old.tokens, lineTokens);
    if (same && old.text === text) return old;
    return { key: old.key, text, tokens: same ? old.tokens : lineTokens };
  });
}

type Ranged = { start: number; end: number };

function sameRanges(a: readonly Ranged[], b: readonly Ranged[]): boolean {
  return a.length === b.length && a.every((range, index) => isShallowEqual(range, b[index]));
}

function sameDecorations(a: CodeLineDecorations, b: CodeLineDecorations): boolean {
  return (
    a.caret === b.caret &&
    sameRanges(a.marks, b.marks) &&
    sameRanges(a.matches, b.matches) &&
    sameRanges(a.brackets, b.brackets)
  );
}

/**
 * The parts of `ranges` by line index, counted from the line's start, in one pass over the ranges.
 * A range that covers only a line's break touches the line and adds no part.
 */
function bucketRanges<T extends Ranged>(
  ranges: readonly T[],
  lines: readonly CodeLine[],
  starts: readonly number[],
): Map<number, T[]> {
  const buckets = new Map<number, T[]>();
  for (const range of ranges) {
    const last = Math.max(range.start, range.end - 1);
    for (let index = lastAtOrBefore(starts, range.start); index < lines.length; index += 1) {
      const from = starts[index] ?? 0;
      if (from > last) break;
      const to = from + (lines[index]?.text.length ?? 0);
      const parts = buckets.get(index) ?? [];
      buckets.set(index, parts);
      if (range.end <= from || range.start >= to) continue;
      parts.push({
        ...range,
        start: Math.max(range.start, from) - from,
        end: Math.min(range.end, to) - from,
      });
    }
  }
  return buckets;
}

/**
 * The decorations of each decorated line, by line key, at offsets from the line's start. A line
 * keeps its decorations object while they stay the same, so only lines whose marks, matches,
 * brackets or caret changed draw again.
 */
export function decorateCodeLines(
  lines: readonly CodeLine[],
  decorations: CodeDecorations,
  previous: ReadonlyMap<number, CodeLineDecorations>,
): Map<number, CodeLineDecorations> {
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.text.length + 1;
  }
  const marks = bucketRanges(decorations.marks, lines, starts);
  const matches = bucketRanges(decorations.matches, lines, starts);
  const brackets = bucketRanges(decorations.brackets, lines, starts);
  const { caret } = decorations;
  const caretLine = caret === null ? [] : [lastAtOrBefore(starts, caret)];
  const touched = new Set([...marks.keys(), ...matches.keys(), ...brackets.keys(), ...caretLine]);
  const decorated = new Map<number, CodeLineDecorations>();
  for (const index of touched) {
    const line = lines[index];
    if (!line) continue;
    const at = caret === null ? -1 : caret - (starts[index] ?? 0);
    const own: CodeLineDecorations = {
      marks: marks.get(index) ?? [],
      matches: matches.get(index) ?? [],
      brackets: brackets.get(index) ?? [],
      caret: at >= 0 && at <= line.text.length ? at : null,
    };
    const old = previous.get(line.key);
    decorated.set(line.key, old && sameDecorations(old, own) ? old : own);
  }
  return decorated;
}

/** Token kinds whose text is not code, so their brackets pair with nothing. */
const textTypes = new Set(['string', 'key', 'comment']);

/** The offset each token of a line starts at, from the line's start. */
function startsOfTokens(line: CodeLine): number[] {
  let offset = 0;
  return line.tokens.map(({ text }) => {
    const start = offset;
    offset += text.length;
    return start;
  });
}

/**
 * Whether the character at each offset is code: not in a string, key or comment token. The line
 * read last keeps its token offsets, so walking the brackets of one long line stays proportional
 * to its length.
 */
export function createLineCodeMask(lines: readonly CodeLine[]): (offset: number) => boolean {
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.text.length + 1;
  }
  let read: { line: CodeLine; tokenStarts: number[] } | undefined;
  return (at) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((starts[middle] ?? 0) <= at) low = middle;
      else high = middle - 1;
    }
    const line = lines[low];
    if (!line) return true;
    if (read?.line !== line) read = { line, tokenStarts: startsOfTokens(line) };
    const from = at - (starts[low] ?? 0);
    // Past the line's text is its line break, which is code.
    if (from >= line.text.length) return true;
    const type = line.tokens[lastAtOrBefore(read.tokenStarts, from)]?.type;
    return !(type && textTypes.has(type));
  };
}
