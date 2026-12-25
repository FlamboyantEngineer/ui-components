// Matching completions against the text typed before the caret: prefixes, then word starts.

import { composeCluster, toSearchable } from '../text-match/match-ranges.js';

/** A completion a text control or an editor offers. */
export interface Completion {
  /** The text shown and matched, and inserted unless `insertText` says otherwise. */
  label: string;
  /** A short explanation shown beside the label. */
  description?: string | undefined;
  /** What the completion is (`keyword`, `person`, `function`, …), published as `data-kind`. */
  kind?: string | undefined;
  /** Longer documentation shown beside the list while the completion is active. */
  documentation?: string | undefined;
  /** The text inserted in place of the label, such as a stored mention token. */
  insertText?: string | undefined;
}

const asciiText = /^[\0-\u007F]*$/;
const wordSeparator = /[\s._\-/:]/;

function isWordStart(label: string, index: number): boolean {
  if (index === 0) return true;
  const previous = label[index - 1] ?? '';
  const character = label[index] ?? '';
  return (
    wordSeparator.test(previous) ||
    (character !== character.toLowerCase() && previous === previous.toLowerCase())
  );
}

/** A label as it is matched, and for each of its code units the place in the label it came from. */
interface FoldedLabel {
  text: string;
  /** Absent while every code unit kept its place. */
  starts?: readonly number[];
}

/** `label` without case or accents, whatever its composition. */
function foldLabel(label: string): FoldedLabel {
  // A vocabulary can hold thousands of words, nearly all of them ASCII.
  if (asciiText.test(label)) return { text: label.toLowerCase() };
  return toSearchable(label, (cluster) => composeCluster(cluster, true).toLowerCase());
}

/** How many characters `query` skips in `lower` as a subsequence from `first`; `null` if it is not one. */
function measureGapsFrom(lower: string, query: string, first: number): number | null {
  let gaps = 0;
  let at = first + 1;
  for (const character of query.slice(1)) {
    const found = lower.indexOf(character, at);
    if (found === -1) return null;
    if (found > at) gaps += 1;
    at = found + 1;
  }
  return gaps;
}

/**
 * The fewest characters `query` skips in `label` as a subsequence starting at a word, trying every
 * word that starts with its first character; `null` if it is no such subsequence.
 */
function measureGaps(label: string, { text, starts }: FoldedLabel, query: string): number | null {
  let best: number | null = null;
  for (let index = 0; index < text.length && best !== 0; index += 1) {
    if (text[index] !== query[0] || !isWordStart(label, starts?.[index] ?? index)) continue;
    const gaps = measureGapsFrom(text, query, index);
    if (gaps !== null && (best === null || gaps < best)) best = gaps;
  }
  return best;
}

/**
 * How well `label` matches `query`, ignoring case, composition and accents: 0 when it starts with it, 1 when a word in it
 * does, more for a scattered match whose characters start at a word; `null` for no match.
 */
export function scoreCompletion(label: string, query: string): number | null {
  return scoreFolded(label, foldLabel(query).text);
}

function scoreFolded(label: string, needle: string): number | null {
  const folded = foldLabel(label);
  if (folded.text.startsWith(needle)) return 0;
  const gaps = measureGaps(label, folded, needle);
  return gaps === null ? null : 1 + gaps;
}

/** The items `score` gives a number, lowest first and otherwise in their order. */
export function rankByScore<T>(items: readonly T[], score: (item: T) => number | null): T[] {
  return items
    .flatMap((item) => {
      const value = score(item);
      return value === null ? [] : [{ item, value }];
    })
    .sort((a, b) => a.value - b.value)
    .map(({ item }) => item);
}

/**
 * The completions matching `query`, best first and otherwise in their order: labels that start
 * with it, then labels whose words hold its characters in order. A label equal to the query is
 * left out; an empty query keeps them all.
 */
export function matchCompletions(completions: readonly Completion[], query: string): Completion[] {
  if (!query) return [...completions];
  const needle = foldLabel(query).text;
  return rankByScore(completions, ({ label }) =>
    label === query ? null : scoreFolded(label, needle),
  );
}
