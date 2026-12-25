// Pure query matching for TextMatch: normalization, term splitting, ranges and whole-word rules.

import { accentMarks } from '../../utils/fold-text.js';

export interface TextMatchRange {
  start: number;
  end: number;
  /** The index, in the terms searched for, of the term that starts the range. */
  term: number;
}

export interface MatchTextOptions {
  /** Fold accented letters to their base letter, so `cafe` matches `café`. */
  ignoreAccents?: boolean | undefined;
}

export interface FindTermRangesOptions extends MatchTextOptions {
  /** Match terms as words (see `isWordMatchAt`) instead of anywhere in the text. */
  matchWords?: boolean | undefined;
}

/** Terms of at least this many characters also match the start of a longer word. */
const wordPrefixMinLength = 3;
/** Letters, digits and the combining marks that belong to them. */
const wordCharacter = /^[\p{L}\p{N}\p{M}]/u;
const separators = /[/_-]/g;
const startsWithCombiningMark = /^\p{M}/u;
/**
 * A character as matching sees it: a Hangul syllable written as conjoining jamo (leading consonant,
 * vowel and optional trailing consonant, or a syllable and a trailing consonant), which composes
 * to one syllable; else one code point. The combining marks after either belong to it.
 */
const characterCluster =
  /(?:[\u1100-\u1112][\u1161-\u1175][\u11a8-\u11c2]?|[\uac00-\ud7a3][\u11a8-\u11c2]|\P{M})\p{M}*|\p{M}+/gsu;
/** Text whose clusters are single ASCII characters, which fold by case and separators alone. */
const asciiText = /^[\0-\u007F]*$/;

/** The code point that ends right before `index`, keeping a surrogate pair whole. */
function characterBefore(text: string, index: number): string | undefined {
  if (index <= 0) return undefined;
  const unit = text.charCodeAt(index - 1);
  const isLowSurrogate = unit >= 0xdc_00 && unit <= 0xdf_ff;
  return text.slice(isLowSurrogate && index >= 2 ? index - 2 : index - 1, index);
}

function isWordCharacter(character: string | undefined): boolean {
  return character !== undefined && wordCharacter.test(character);
}

/**
 * Whether `term`, found at `index` in `text`, counts as a word match: it starts a word, and either
 * ends it or is at least three characters long (so a partly typed word still matches). Characters
 * are whole code points, and a combining mark belongs to the word of its letter.
 * `text` and `term` are compared as given; normalize both first.
 */
export function isWordMatchAt(text: string, index: number, term: string): boolean {
  if (index < 0 || isWordCharacter(characterBefore(text, index))) return false;
  if (Array.from(term).length >= wordPrefixMinLength) return true;
  return !isWordCharacter(text.slice(index + term.length, index + term.length + 2));
}

/** Every index at which `term` is a word match in `text`. */
export function findWordMatches(text: string, term: string): number[] {
  const positions: number[] = [];
  if (!term) return positions;
  for (let index = text.indexOf(term); index !== -1; index = text.indexOf(term, index + 1)) {
    if (isWordMatchAt(text, index, term)) positions.push(index);
  }
  return positions;
}

/**
 * Text as matching compares it without case: composed (NFC), lower case and composed again, so a
 * letter written with combining marks equals its composed form, `ẞ` equals `ß` and `ς` equals `σ`. Unlike
 * `normalizeMatchText`, it keeps accents and separators, for comparing whole labels.
 */
export function foldMatchCase(text: string): string {
  return text.normalize('NFC').toLowerCase().normalize('NFC').replaceAll('ς', 'σ');
}

/**
 * One character cluster composed, or without its accents, in its own case: a composed `é` and an `e`
 * with a combining accent are the same, and without accents a dotless `ı` is an `i`, as `İ` is `I`.
 */
export function composeCluster(cluster: string, ignoreAccents: boolean): string {
  if (cluster.length === 1 && cluster <= '\u007F') return cluster;
  if (!ignoreAccents) return cluster.normalize('NFC');
  const bare = cluster.normalize('NFD').replaceAll(accentMarks, '');
  // A lone character has nothing to compose with; the jamo of a decomposed syllable do.
  const base = bare.length === 1 ? bare : bare.normalize('NFC');
  return base === 'ı' ? 'i' : base;
}

/**
 * One character cluster as matching sees it: composed or accent-free, lower case, separators as
 * spaces. A final sigma is a sigma, since a cluster lower-cased alone never ends a word.
 */
function foldCluster(cluster: string, ignoreAccents: boolean): string {
  const base = composeCluster(cluster, ignoreAccents);
  const folded = base.toLowerCase().normalize('NFC').replaceAll(separators, ' ');
  return folded === 'ς' ? 'σ' : folded;
}

/** Searchable text, and for each of its code units the range of the original it came from. */
export interface Searchable {
  text: string;
  starts: number[];
  ends: number[];
}

/** `text` folded one character cluster at a time by `fold`, with the way back to the original. */
export function toSearchable(text: string, fold: (cluster: string) => string): Searchable {
  const searchable: Searchable = { text: '', starts: [], ends: [] };
  for (const { 0: cluster, index } of text.matchAll(characterCluster)) {
    const folded = fold(cluster);
    searchable.text += folded;
    for (let unit = 0; unit < folded.length; unit += 1) {
      searchable.starts.push(index);
      searchable.ends.push(index + cluster.length);
    }
  }
  return searchable;
}

/**
 * Lower-cases `text`, composes each letter with its combining marks and turns `/`, `_` and `-` into
 * spaces. With `ignoreAccents`, an accented letter becomes its base letter (`é` → `e`), whether
 * the text writes it composed or with combining marks.
 */
export function normalizeMatchText(text: string, options: MatchTextOptions = {}): string {
  if (asciiText.test(text)) return text.toLowerCase().replaceAll(separators, ' ');
  const ignoreAccents = options.ignoreAccents ?? false;
  let folded = '';
  for (const [cluster] of text.matchAll(characterCluster)) {
    folded += foldCluster(cluster, ignoreAccents);
  }
  return folded;
}

/**
 * The most distinct terms a query searches. A search box never needs more, and a pasted page as a
 * query would otherwise cost terms times occurrences on every text it highlights.
 */
const maxMatchTerms = 64;

/**
 * Splits a typed query into normalized, non-empty terms, each once in the order it first appears,
 * and at most `maxMatchTerms` of them.
 */
export function splitMatchTerms(query: string, options: MatchTextOptions = {}): string[] {
  const terms = new Set(normalizeMatchText(query, options).split(/\s+/).filter(Boolean));
  return [...terms].slice(0, maxMatchTerms);
}

/** How occurrences count: as words, and whether accents may be left out. */
interface MatchRules {
  matchWords: boolean;
  ignoreAccents: boolean;
}

/** A term found at an index of the normalized text. */
interface Occurrence {
  start: number;
  term: string;
}

/**
 * Whether an occurrence of `term` at `start` counts. Without `ignoreAccents` it may not stop before
 * a combining mark left after composing, so `q` does not match `q` with an accent.
 */
function isMatchAt(haystack: string, { start, term }: Occurrence, rules: MatchRules): boolean {
  if (rules.matchWords && !isWordMatchAt(haystack, start, term)) return false;
  const end = start + term.length;
  return rules.ignoreAccents || !startsWithCombiningMark.test(haystack.slice(end, end + 2));
}

/** Whether `term` occurs in `haystack` by the rules, stopping at the first occurrence that counts. */
function hasOccurrence(haystack: string, term: string, rules: MatchRules): boolean {
  for (
    let start = haystack.indexOf(term);
    start !== -1;
    start = haystack.indexOf(term, start + 1)
  ) {
    if (isMatchAt(haystack, { start, term }, rules)) return true;
  }
  return false;
}

/** Non-overlapping occurrences of `term` in `haystack`, tagged with the term's index. */
function findOccurrences(
  haystack: string,
  { term, index }: { term: string; index: number },
  rules: MatchRules,
) {
  const ranges: TextMatchRange[] = [];
  let from = 0;
  while (from + term.length <= haystack.length) {
    const start = haystack.indexOf(term, from);
    if (start < 0) break;
    if (!isMatchAt(haystack, { start, term }, rules)) {
      from = start + 1;
      continue;
    }
    ranges.push({ start, end: start + term.length, term: index });
    from = start + term.length;
  }
  return ranges;
}

/**
 * The terms as the text is searched: folded the same way, empty ones kept so indexes hold. A term
 * folded the same as an earlier one, or past the first `maxMatchTerms` distinct ones, is `null`, so
 * a repeated term is searched once under its first index.
 */
function foldTerms(terms: readonly string[], ignoreAccents: boolean): Array<string | null> {
  const seen = new Set<string>();
  return terms.map((term) => {
    const folded = normalizeMatchText(term, { ignoreAccents });
    if (!folded) return folded;
    if (seen.has(folded) || seen.size >= maxMatchTerms) return null;
    seen.add(folded);
    return folded;
  });
}

/**
 * The ranges of `text` where any term occurs, sorted, with overlapping or touching ranges merged
 * (keeping the term that starts first). Text and terms match whatever their composition, and a
 * range always covers whole characters: never half a surrogate pair, never a letter without its
 * combining marks.
 */
export function findTermRanges(
  text: string,
  terms: readonly string[],
  { matchWords = false, ignoreAccents = false }: FindTermRangesOptions = {},
): TextMatchRange[] {
  if (terms.length === 0) return [];
  // ASCII folding preserves UTF-16 offsets, so these matches need no offset maps.
  const searchable = asciiText.test(text)
    ? null
    : toSearchable(text, (cluster) => foldCluster(cluster, ignoreAccents));
  const haystack = searchable?.text ?? text.toLowerCase().replaceAll(separators, ' ');
  const rules = { matchWords, ignoreAccents };
  const ranges = foldTerms(terms, ignoreAccents).flatMap((term, index) =>
    term ? findOccurrences(haystack, { term, index }, rules) : [],
  );
  ranges.sort((left, right) => left.start - right.start || left.end - right.end);
  const merged: TextMatchRange[] = [];
  for (const { start, end, term } of ranges) {
    const range = {
      start: searchable?.starts[start] ?? start,
      end: searchable?.ends[end - 1] ?? end,
      term,
    };
    const last = merged.at(-1);
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  return merged;
}

/**
 * A test of whether every term occurs in text already folded by `normalizeMatchText` with the same
 * options. The terms are folded once, so one query tests many texts without folding them again.
 */
export function createFoldedTermsTest(
  terms: readonly string[],
  options: MatchTextOptions = {},
): (folded: string) => boolean {
  const ignoreAccents = options.ignoreAccents ?? false;
  const folded = foldTerms(terms, ignoreAccents).filter((term) => term !== null);
  const rules = { matchWords: false, ignoreAccents };
  return (haystack) =>
    folded.every((term) => term.length > 0 && hasOccurrence(haystack, term, rules));
}

/** Whether every term occurs in `text`. No terms means no filter, so any text matches. */
export function textMatchesTerms(
  text: string,
  terms: readonly string[],
  options: MatchTextOptions = {},
): boolean {
  return createFoldedTermsTest(terms, options)(normalizeMatchText(text, options));
}

/** How the library's collection filters compare text: without case, composition or accents. */
const filterOptions: MatchTextOptions = { ignoreAccents: true };

/** Text as `createFoldedTextFilter` tests it, for a caller that keeps folded text between queries. */
export function foldMatchText(text: string): string {
  return normalizeMatchText(text, filterOptions);
}

/**
 * The test a collection filter makes of text folded by `foldMatchText`: it holds every word of
 * `query`, in any order. A query without words is no filter: null.
 */
export function createFoldedTextFilter(query: string): ((folded: string) => boolean) | null {
  const terms = splitMatchTerms(query, filterOptions);
  return terms.length > 0 ? createFoldedTermsTest(terms, filterOptions) : null;
}

/** The test a collection filter makes of text as written; null for a query without words. */
export function createTextFilter(query: string): ((text: string) => boolean) | null {
  const matches = createFoldedTextFilter(query);
  return matches && ((text) => matches(foldMatchText(text)));
}
