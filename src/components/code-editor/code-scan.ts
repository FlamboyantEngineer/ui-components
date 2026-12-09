// Tokenizing again only around an edit. A preset tokenizer reads the source one step at a time, each
// step a token read at an offset from the text there and the one character before it. After an
// edit, the steps before the line above the edit stay; scanning starts again there and stops at the
// first step past the edit that starts where an old step started, since every step from there on
// reads the same text and so comes out the same. A scan may also stop part way, at a limit, and
// go on later from where it stopped.

import { requireDefined } from '../../utils/require-defined.js';
import type { CodeToken } from './code-layers.js';

/** Reads the token at `offset`: never empty, and as long as the text it covers. */
export type CodeScanStep = (source: string, offset: number) => CodeToken;

/** The tokens of a source in the steps that read them, with the offset each one starts at. */
export interface CodeScan {
  starts: number[];
  tokens: CodeToken[];
  /** Where the steps end: the source's length, or less while the rest is not read yet. */
  end: number;
}

/** Reads on from where `scan` ends to the first step boundary at or past `limit`, in place. */
export function scanTo(
  step: CodeScanStep,
  scan: CodeScan,
  { source, limit }: { source: string; limit: number },
): void {
  let offset = scan.end;
  const stop = Math.min(limit, source.length);
  while (offset < stop) {
    const token = step(source, offset);
    scan.starts.push(offset);
    scan.tokens.push(token);
    offset += Math.max(1, token.text.length);
  }
  scan.end = offset;
}

/** The steps of a source, read up to `limit` (by default, all of it). */
export function scanAll(step: CodeScanStep, source: string, limit = source.length): CodeScan {
  const scan: CodeScan = { starts: [], tokens: [], end: 0 };
  scanTo(step, scan, { source, limit });
  return scan;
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
  /** Where the sources differ: the shared start and the length of the shared end. */
  edit: { start: number; end: number };
}

/** Where a scan stops reading again: at an old step it meets, its old end, or the source's end. */
function findMeeting(scan: CodeScan, { offset, delta }: { offset: number; delta: number }) {
  if (offset - delta >= scan.end) return scan.starts.length;
  let old = lastAtOrBefore(scan.starts, offset - delta);
  if ((scan.starts[old] ?? 0) < offset - delta) old += 1;
  return scan.starts[old] === offset - delta ? old : -1;
}

/**
 * Updates `scan` to the steps of `next`, read again only from the line above the edit to where
 * they meet the old ones, or to where the old scan ended. It changes the lists in place, since
 * copying the many steps after an edit would cost more than reading the few around it. Returns
 * null, changing nothing, when the edit lies past where the scan ended.
 */
export function rescan(
  step: CodeScanStep,
  { scan, source }: { scan: CodeScan; source: string },
  next: string,
): CodeRescan | null {
  const edit = findEdit(source, next);
  if (edit.start > scan.end || (edit.start === scan.end && scan.end < source.length)) return null;
  const delta = next.length - source.length;
  const editEnd = next.length - edit.end;
  const kept =
    scan.starts.length === 0 ? 0 : lastAtOrBefore(scan.starts, lineAbove(source, edit.start));
  const from = scan.starts[kept] ?? 0;
  const starts: number[] = [];
  const tokens: CodeToken[] = [];
  let old = scan.starts.length;
  let isMet = false;
  let offset = from;
  while (offset < next.length) {
    if (offset > editEnd) {
      const met = findMeeting(scan, { offset, delta });
      if (met !== -1) {
        old = met;
        isMet = met < scan.starts.length;
        break;
      }
    }
    const token = step(next, offset);
    starts.push(offset);
    tokens.push(token);
    offset += Math.max(1, token.text.length);
  }
  const oldEnd = scan.end;
  const range = { at: kept, count: old - kept };
  replaceRange(scan.starts, range, starts);
  replaceRange(scan.tokens, range, tokens);
  for (let index = kept + starts.length; index < scan.starts.length; index++)
    scan.starts[index] = (scan.starts[index] ?? 0) + delta;
  // The old steps it met read on to the old end; else it read to the old end or the source's.
  scan.end = isMet ? oldEnd + delta : offset;
  return { from, to: offset, edit };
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
