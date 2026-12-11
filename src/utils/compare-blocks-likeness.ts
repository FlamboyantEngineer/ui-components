// The cheap bound compareBlocks' pairing checks before a similarity diff (specs/REDLINE-COMPARE.md,
// UIC-REDLINE-COMPARE-1.2): the heaviest word sequence two texts share, in order.

import { splitWords } from './diff.js';

const wordPattern = /^[\p{L}\p{N}\p{M}_]+$/u;

/** A text's words in order, by id shared across the texts weighed together, and their lengths. */
export interface WordSequence {
  ids: readonly number[];
  lengths: readonly number[];
  /** The characters of the text's spaces and punctuation. */
  separatorLength: number;
  /** The text's whole length. */
  length: number;
}

/** Reads texts into word sequences whose ids are shared by every text the reader has read. */
export function createWordReader() {
  const ids = new Map<string, number>();
  return (text: string): WordSequence => {
    const wordIds: number[] = [];
    const lengths: number[] = [];
    let separatorLength = 0;
    for (const token of splitWords(text)) {
      if (!wordPattern.test(token)) {
        separatorLength += token.length;
        continue;
      }
      let id = ids.get(token);
      if (id === undefined) {
        id = ids.size;
        ids.set(token, id);
      }
      wordIds.push(id);
      lengths.push(token.length);
    }
    return { ids: wordIds, lengths, separatorLength, length: text.length };
  };
}

/** The positions of each word id in a sequence, last first. */
function positionsByWord(sequence: WordSequence): Map<number, number[]> {
  const positions = new Map<number, number[]>();
  for (let index = sequence.ids.length - 1; index >= 0; index -= 1) {
    const id = sequence.ids[index] ?? -1;
    const list = positions.get(id);
    if (list) list.push(index);
    else positions.set(id, [index]);
  }
  return positions;
}

/**
 * The most word characters two sequences keep in the same order (a heaviest common subsequence),
 * found from the matching word pairs alone (Hunt and Szymanski, with a prefix-maximum tree), or
 * `null` once more than `maxMatches` pairs match, where it would cost more than a diff.
 */
function heaviestCommonWords(a: WordSequence, b: WordSequence, maxMatches: number): number | null {
  const positions = positionsByWord(b);
  let matches = 0;
  for (const id of a.ids) matches += positions.get(id)?.length ?? 0;
  if (matches > maxMatches) return null;
  // tree[i] holds the heaviest sequence ending at or before a run of b's positions, 1-based.
  const tree = new Array<number>(b.ids.length + 1).fill(0);
  const best = (end: number) => {
    let found = 0;
    for (let index = end; index > 0; index -= index & -index) {
      found = Math.max(found, tree[index] ?? 0);
    }
    return found;
  };
  const raise = (position: number, value: number) => {
    for (let index = position + 1; index < tree.length; index += index & -index) {
      if ((tree[index] ?? 0) < value) tree[index] = value;
    }
  };
  a.ids.forEach((id, index) => {
    const weight = a.lengths[index] ?? 0;
    // Last position first, so one word of `a` never extends a sequence it has just ended.
    for (const position of positions.get(id) ?? []) raise(position, best(position) + weight);
  });
  return best(b.ids.length);
}

/** How much of two texts a word diff could keep, and would likely keep, in characters. */
export interface KeptCharacters {
  /**
   * The most it can keep: the heaviest shared word sequence and every space and punctuation mark
   * the shorter side holds.
   */
  most: number;
  /**
   * What it likely keeps: the heaviest shared word sequence, with the texts' spaces and
   * punctuation in the same proportion as their words. Pairing decides by it once its diffs
   * have spent their total.
   */
  likely: number;
}

/**
 * How much of two texts a word diff can keep and likely keeps; `null` when counting it would cost
 * more than a diff.
 */
export function keptCharacters(
  a: WordSequence,
  b: WordSequence,
  maxMatches: number,
): KeptCharacters | null {
  const words = heaviestCommonWords(a, b, maxMatches);
  if (words === null) return null;
  const separators = Math.min(a.separatorLength, b.separatorLength);
  const wordCharacters = a.length - a.separatorLength + b.length - b.separatorLength;
  const likely =
    wordCharacters === 0 ? separators : (words * (a.length + b.length)) / wordCharacters;
  return { most: words + separators, likely };
}
