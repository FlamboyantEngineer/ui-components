// Tokenizing again only around an edit. A preset tokenizer reads the source one step at a time, each
// step a token read at an offset from the text there and the one character before it. After an
// edit, the steps before the line above the edit stay; scanning starts again there and stops at the
// first step past the edit that starts where an old step started, since every step from there on
// reads the same text and so comes out the same.

import { requireDefined } from '../../utils/require-defined.js';
import type { CodeToken } from './code-layers.js';

/** Reads the token at `offset`: never empty, and as long as the text it covers. */
export type CodeScanStep = (source: string, offset: number) => CodeToken;

/** The tokens of a source in the steps that read them, with the offset each one starts at. */
export interface CodeScan {
  starts: number[];
  tokens: CodeToken[];
}

/** The steps of a whole source. */
export function scanAll(step: CodeScanStep, source: string): CodeScan {
  const starts: number[] = [];
  const tokens: CodeToken[] = [];
  for (let offset = 0; offset < source.length;) {
    const token = step(source, offset);
    starts.push(offset);
    tokens.push(token);
    offset += Math.max(1, token.text.length);
  }
  return { starts, tokens };
}

/** The index of the last of `starts` at or before `offset`, or 0. */
export function lastAtOrBefore(starts: readonly number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((starts[middle] ?? 0) <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** Characters compared at once while looking for where an edit starts and ends. */
const block = 1024;

/** Where `next` differs from `previous`: the shared start, and the shared end after it. */
function findEdit(previous: string, next: string) {
  const limit = Math.min(previous.length, next.length);
  let start = 0;
  // Whole blocks first, which the engine compares far faster than one character at a time.
  while (
    start + block <= limit &&
    previous.slice(start, start + block) === next.slice(start, start + block)
  )
    start += block;
  while (start < limit && previous.charCodeAt(start) === next.charCodeAt(start)) start += 1;
  let end = 0;
  while (
    end + block <= limit - start &&
    previous.slice(previous.length - end - block, previous.length - end) ===
      next.slice(next.length - end - block, next.length - end)
  )
    end += block;
  while (
    end < limit - start &&
    previous.charCodeAt(previous.length - 1 - end) === next.charCodeAt(next.length - 1 - end)
  )
    end += 1;
  return { start, end };
}

/** The start of the line before the one that holds `offset`, so a step's look back stays read. */
function lineAbove(source: string, offset: number): number {
  const lineStart = offset === 0 ? 0 : source.lastIndexOf('\n', offset - 1) + 1;
  return lineStart === 0 ? 0 : source.lastIndexOf('\n', lineStart - 2) + 1;
}

/** Puts `items` in place of `count` entries at `at`, moving the entries after them in place. */
function replaceRange<T>(
  list: T[],
  { at, count }: { at: number; count: number },
  items: readonly T[],
) {
  const length = list.length;
  const grown = items.length - count;
  // Grown by pushing, not by its length, which would leave holes and slow every later read.
  const filler = items.slice(0, 1);
  for (let index = 0; index < grown; index++) list.push(...filler);
  list.copyWithin(at + items.length, at + count, length);
  if (grown < 0) list.length = length + grown;
  items.forEach((item, index) => {
    list[at + index] = item;
  });
}

/** The range of the new source whose steps a scan read again. */
interface CodeRescan {
  from: number;
  to: number;
}

/**
 * Updates `scan` to the steps of `next`, read again only from the line above the edit to where
 * they meet the old ones. It changes the lists in place, since copying the many steps after an
 * edit would cost more than reading the few around it.
 */
export function rescan(
  step: CodeScanStep,
  { scan, source }: { scan: CodeScan; source: string },
  next: string,
): CodeRescan {
  const edit = findEdit(source, next);
  const delta = next.length - source.length;
  const editEnd = next.length - edit.end;
  const kept =
    scan.starts.length === 0 ? 0 : lastAtOrBefore(scan.starts, lineAbove(source, edit.start));
  const from = scan.starts[kept] ?? 0;
  const starts: number[] = [];
  const tokens: CodeToken[] = [];
  let old = kept;
  let offset = from;
  while (offset < next.length) {
    if (offset > editEnd) {
      while ((scan.starts[old] ?? Infinity) < offset - delta) old += 1;
      if (scan.starts[old] === offset - delta) break;
    }
    const token = step(next, offset);
    starts.push(offset);
    tokens.push(token);
    offset += Math.max(1, token.text.length);
  }
  const replaced = (offset < next.length ? old : scan.starts.length) - kept;
  const range = { at: kept, count: replaced };
  replaceRange(scan.starts, range, starts);
  replaceRange(scan.tokens, range, tokens);
  for (let index = kept + starts.length; index < scan.starts.length; index++)
    scan.starts[index] = (scan.starts[index] ?? 0) + delta;
  return { from, to: offset };
}

/**
 * The tokens of the source from `from` to `to` (one line, without its break), cut from the steps
 * that cover it, with neighbouring plain pieces joined into one.
 */
export function tokensBetween(scan: CodeScan, from: number, to: number): CodeToken[] {
  const pieces: CodeToken[] = [];
  if (from >= to) return pieces;
  for (let index = lastAtOrBefore(scan.starts, from); index < scan.starts.length; index++) {
    const start = scan.starts[index] ?? 0;
    if (start >= to) break;
    const token = requireDefined(scan.tokens[index]);
    const text = token.text.slice(Math.max(0, from - start), to - start);
    if (!text) continue;
    const last = pieces.at(-1);
    if (!token.type && last && !last.type) pieces[pieces.length - 1] = { text: last.text + text };
    else pieces.push(token.type ? { text, type: token.type } : { text });
  }
  return pieces;
}
