import { escapeRegExp } from '../../utils/escape-regexp.js';
import { requireDefined } from '../../utils/require-defined.js';
import { isTextItem, type PdfTextContent } from './pdf-engine.js';

/** A page's searchable text: its runs joined, with a line break after each run that ends a line. */
export interface PdfPageText {
  text: string;
  /** Where each run starts in `text`. */
  starts: number[];
  lengths: number[];
}

/** One occurrence of the query, as offsets into its page's text. */
export interface PdfMatch {
  pageIndex: number;
  start: number;
  end: number;
}

/** How the find matches the query. */
export interface PdfSearchOptions {
  /** Highlights every match, not only the current one. Defaults to true. */
  highlightAll?: boolean | undefined;
  /** Tells upper and lower case apart. */
  matchCase?: boolean | undefined;
  /** Folds accented letters to their base letter, so `cafe` finds `café`. */
  ignoreAccents?: boolean | undefined;
  /** Finds the query only where it is a whole word or words. */
  wholeWords?: boolean | undefined;
}

/** The part of a match that lies in one text run, as offsets into that run. */
export interface PdfMatchRange {
  run: number;
  start: number;
  end: number;
  isCurrent: boolean;
}

const combiningMarks = /\p{M}/gu;
// A letter, mark, digit or underscore on either side of a match makes it part of a longer word.
const wordBefore = String.raw`(?<![\p{L}\p{M}\p{N}_])`;
const wordAfter = String.raw`(?![\p{L}\p{M}\p{N}_])`;

/** Each page's text folded by `foldAccents`, kept while the page is, so a new query folds nothing. */
const foldedTexts = new WeakMap<PdfPageText, string>();

/**
 * Accented letters as their base letter, one character at a time, so an index in the result is the
 * same index in `text`. A letter whose base form has another length is kept.
 */
function foldAccents(text: string): string {
  let folded = '';
  for (const character of text) {
    const base = character.normalize('NFD').replaceAll(combiningMarks, '');
    folded += base.length === character.length ? base : character;
  }
  return folded;
}

function readFoldedText(page: PdfPageText): string {
  const cached = foldedTexts.get(page);
  if (cached !== undefined) return cached;
  const folded = foldAccents(page.text);
  foldedTexts.set(page, folded);
  return folded;
}

const trailingMarks = String.raw`\p{M}*`;

/** A folded query character can match the original syllable or its decomposed letters. */
function accentPattern(character: string): string {
  if (character.charCodeAt(0) < 128) return escapeRegExp(character) + trailingMarks;
  const base = character.normalize('NFD').replaceAll(combiningMarks, '');
  const letters = Array.from(base)
    .map((letter) => escapeRegExp(letter) + trailingMarks)
    .join('');
  // Page folding preserves characters such as Hangul whose decompositions would move offsets.
  return base.length === character.length
    ? letters
    : `(?:${escapeRegExp(character)}${trailingMarks}|${letters})`;
}

/**
 * The query as a pattern: whitespace matches any whitespace; ignoring accents, any combining mark
 * may follow each character, so a decomposed accent in the page's text matches too.
 */
function createQueryPattern(query: string, options: PdfSearchOptions): RegExp | null {
  const text = options.ignoreAccents
    ? query.normalize('NFC').replaceAll(combiningMarks, '')
    : query;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = options.ignoreAccents ? accentPattern : escapeRegExp;
  const body = words.map((word) => Array.from(word).map(pattern).join('')).join(String.raw`\s+`);
  const source = options.wholeWords ? `${wordBefore}${body}${wordAfter}` : body;
  return new RegExp(source, options.matchCase ? 'gu' : 'giu');
}

function findFirstRun(page: PdfPageText, offset: number): number {
  let low = 0;
  let high = page.starts.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const end = (page.starts[middle] ?? 0) + (page.lengths[middle] ?? 0);
    if (end <= offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

function appendRunRanges(
  page: PdfPageText,
  match: PdfMatch,
  { ranges, isCurrent }: { ranges: PdfMatchRange[]; isCurrent: boolean },
): void {
  for (let run = findFirstRun(page, match.start); run < page.starts.length; run += 1) {
    const runStart = page.starts[run] ?? 0;
    if (runStart >= match.end) break;
    const start = Math.max(match.start, runStart);
    const end = Math.min(match.end, runStart + (page.lengths[run] ?? 0));
    if (start < end) ranges.push({ run, start: start - runStart, end: end - runStart, isCurrent });
  }
}

export function createPageText(content: PdfTextContent): PdfPageText {
  const page: PdfPageText = { text: '', starts: [], lengths: [] };
  for (const item of content.items) {
    if (!isTextItem(item)) continue;
    page.starts.push(page.text.length);
    page.lengths.push(item.str.length);
    page.text += item.hasEOL ? `${item.str}\n` : item.str;
  }
  return page;
}

/**
 * Every occurrence of `query` in page order, ignoring case unless `matchCase`. Whitespace in the
 * query matches any run of whitespace, including a line break, so a phrase is found across lines.
 */
export function findTextMatches(
  pages: readonly PdfPageText[],
  query: string,
  options: PdfSearchOptions = {},
): PdfMatch[] {
  const pattern = createQueryPattern(query, options);
  if (!pattern) return [];
  return pages.flatMap((page, pageIndex) =>
    [...(options.ignoreAccents ? readFoldedText(page) : page.text).matchAll(pattern)].map(
      (found) => ({
        pageIndex,
        start: found.index,
        end: found.index + found[0].length,
      }),
    ),
  );
}

/** The first match on `pageIndex` or after it, wrapping to the first match. */
export function findMatchFrom(matches: readonly PdfMatch[], pageIndex: number): number {
  return Math.max(
    0,
    matches.findIndex((match) => match.pageIndex >= pageIndex),
  );
}

/** The ranges of every page that has matches, keyed by page index, none current; none without `highlightAll`. */
export function groupMatchRanges(
  pages: readonly PdfPageText[],
  matches: readonly PdfMatch[],
  highlightAll = true,
): ReadonlyMap<number, PdfMatchRange[]> {
  const groups = new Map<number, PdfMatchRange[]>();
  if (!highlightAll) return groups;
  for (const match of matches) {
    const page = pages[match.pageIndex];
    if (!page) continue;
    const ranges = groups.get(match.pageIndex) ?? [];
    appendRunRanges(page, match, { ranges, isCurrent: false });
    groups.set(match.pageIndex, ranges);
  }
  return groups;
}

/**
 * `groups` with the page of the `current` match grouped again so that match is current: every
 * match on the page with `highlightAll`, or the current one alone. Every other page keeps its
 * ranges as they are, so stepping through matches draws only the pages it leaves and reaches.
 */
export function markCurrentMatch(
  groups: ReadonlyMap<number, PdfMatchRange[]>,
  { pages, matches }: { pages: readonly PdfPageText[]; matches: readonly PdfMatch[] },
  { current, highlightAll = true }: { current: number; highlightAll?: boolean | undefined },
): ReadonlyMap<number, PdfMatchRange[]> {
  const match = matches[current];
  const page = match && pages[match.pageIndex];
  if (!match || !page) return groups;
  const onPage = (index: number) => matches[index]?.pageIndex === match.pageIndex;
  let first = current;
  if (highlightAll) while (onPage(first - 1)) first -= 1;
  const ranges: PdfMatchRange[] = [];
  for (let index = first; index === current || (highlightAll && onPage(index)); index += 1) {
    appendRunRanges(page, requireDefined(matches[index]), { ranges, isCurrent: index === current });
  }
  return new Map(groups).set(match.pageIndex, ranges);
}
