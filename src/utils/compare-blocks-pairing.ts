// Pairs the similar blocks of a change run in compareBlocks (specs/REDLINE-COMPARE.md,
// UIC-REDLINE-COMPARE-1.2), weighing a bounded number of candidates per block.

import type { DocumentBlock } from './compare-blocks.js';
import {
  createWordReader,
  mostKeptCharacters,
  type WordSequence,
} from './compare-blocks-likeness.js';
import { diffWords, splitWords } from './diff.js';
import { requireDefined } from './require-defined.js';

/** The deleted and inserted blocks between two runs of shared blocks, by index. */
interface ChangeRun {
  deleted: readonly number[];
  inserted: readonly number[];
}

/** Both documents' blocks, and the blocks already paired as moves (old index ↔ new index). */
interface PairingBlocks<B extends DocumentBlock> {
  oldBlocks: readonly B[];
  newBlocks: readonly B[];
  movedTo: ReadonlyMap<number, number>;
  movedFrom: ReadonlyMap<number, number>;
}

/** Paired blocks without ids share at least this fraction of their characters. */
const similarityThreshold = 0.5;

/** The most word diffs a deleted block runs against inserted blocks while looking for its pair. */
const maxSimilarityDiffs = 8;

/** How many inserted blocks right after the last pair each deleted block always considers. */
const nearbyCandidates = 16;

/**
 * A word more inserted blocks of a run hold than this is too common to find candidates by: it
 * would make every block a candidate, as a Cartesian scan does.
 */
const maxWordBlocks = 64;

/** The most inserted blocks a deleted block weighs while looking for its pair, nearest first. */
const maxCandidates = 128;

/**
 * The token comparisons one similarity diff may make: twice the square of the two texts' tokens,
 * at least sixteen per character, which lets a pair at the threshold finish, and at most
 * `maxDiffWork`, so no pair blocks the page.
 */
const comparisonsPerCharacter = 16;
const maxDiffWork = 2_000_000;

/** The most matching word pairs the ordered bound counts, per word of the two texts. */
const matchesPerWord = 32;

/**
 * The fraction of the two texts' characters their word diff keeps, at least. Each diff has its own
 * allowance, so an unrelated candidate weighed first never leaves too little for the real pair;
 * a pair the diff cannot settle within it counts as unlike, never as more alike than it is.
 */
function measureSimilarity(oldText: string, newText: string): number {
  const total = oldText.length + newText.length;
  if (total === 0) return 1;
  const tokens = splitWords(oldText).length + splitWords(newText).length;
  const remaining = Math.min(
    maxDiffWork,
    Math.max(comparisonsPerCharacter * total, 2 * tokens * tokens),
  );
  const kept = diffWords(oldText, newText, { remaining })
    .filter((hunk) => hunk.kind === 'equal')
    .reduce((sum, hunk) => sum + hunk.text.length, 0);
  return (2 * kept) / total;
}

/**
 * Whether the words two texts share in order, with all their spaces and punctuation, could reach
 * the threshold: rules out texts that hold the same words in another order without a diff.
 */
function couldBeSimilarInOrder(oldWords: WordSequence, newWords: WordSequence): boolean {
  const maxMatches = matchesPerWord * (oldWords.ids.length + newWords.ids.length);
  const kept = mostKeptCharacters(oldWords, newWords, maxMatches);
  return kept === null || 2 * kept >= similarityThreshold * (oldWords.length + newWords.length);
}

/** How many times a text holds each of its word tokens. */
type TokenCounts = ReadonlyMap<string, number>;

function countTokens(text: string): TokenCounts {
  const counts = new Map<string, number>();
  for (const token of splitWords(text)) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}

/**
 * Whether two texts could reach the similarity threshold, checked without a diff: a word diff
 * keeps at most the shorter text, and at most the tokens both texts hold, as often as both do.
 */
function couldBeSimilar(
  [oldText, oldCounts]: readonly [string, TokenCounts, WordSequence],
  [newText, newCounts]: readonly [string, TokenCounts, WordSequence],
): boolean {
  const needed = similarityThreshold * (oldText.length + newText.length);
  if (2 * Math.min(oldText.length, newText.length) < needed) return false;
  const [fewer, more] =
    oldCounts.size <= newCounts.size ? [oldCounts, newCounts] : [newCounts, oldCounts];
  let shared = 0;
  for (const [token, count] of fewer) {
    shared += Math.min(count, more.get(token) ?? 0) * token.length;
    if (2 * shared >= needed) return true;
  }
  return false;
}

/** Each block's text with its token counts and its words in order, read once, on first use. */
function createTokenCache(
  blocks: readonly DocumentBlock[],
  readWords: (text: string) => WordSequence,
) {
  const cache = new Map<number, readonly [string, TokenCounts, WordSequence]>();
  return (index: number) => {
    let entry = cache.get(index);
    if (!entry) {
      const { text } = requireDefined(blocks[index]);
      entry = [text, countTokens(text), readWords(text)];
      cache.set(index, entry);
    }
    return entry;
  };
}

/** The run's positions of the inserted blocks free to pair that hold each word, in order. */
function indexWords(
  run: ChangeRun,
  isCandidate: (newIndex: number) => boolean,
  tokens: ReturnType<typeof createTokenCache>,
) {
  const positions = new Map<string, number[]>();
  run.inserted.forEach((newIndex, position) => {
    if (!isCandidate(newIndex)) return;
    for (const token of tokens(newIndex)[1].keys()) {
      const list = positions.get(token);
      if (!list) positions.set(token, [position]);
      else if (list.length <= maxWordBlocks) list.push(position);
    }
  });
  return positions;
}

/**
 * The run's positions a deleted block considers, from `from` on and in order: the next few after
 * the last pair, and those holding one of its words that few inserted blocks hold.
 */
function findCandidates(
  counts: TokenCounts,
  words: ReadonlyMap<string, readonly number[]>,
  { from, end }: { from: number; end: number },
): number[] {
  const found = new Set<number>();
  for (let position = from; position < Math.min(end, from + nearbyCandidates); position += 1) {
    found.add(position);
  }
  for (const token of counts.keys()) {
    const list = words.get(token);
    if (!list || list.length > maxWordBlocks) continue;
    for (const position of list) if (position >= from) found.add(position);
  }
  return [...found].sort((a, b) => a - b).slice(0, maxCandidates);
}

/**
 * Pairs the deleted and inserted blocks of a run that have no ids and read alike, in order: each
 * deleted block takes the first similar inserted block after the last one taken. It considers only
 * the few inserted blocks right after the last pair and those sharing a word few blocks hold, at
 * most `maxCandidates` of them, so unrelated blocks never form a Cartesian scan. Candidates whose lengths or shared words rule the
 * threshold out are skipped without a diff, a deleted block runs at most `maxSimilarityDiffs`
 * diffs, and its diffs and word count checks share an allowance proportional to its length, so
 * a long rewritten run stays linear in its text, whatever the blocks hold.
 */
export function* pairSimilar<B extends DocumentBlock>(alignment: PairingBlocks<B>, run: ChangeRun) {
  const { oldBlocks, newBlocks, movedTo, movedFrom } = alignment;
  const isFree = (block: B) => block.id === undefined;
  const isCandidate = (newIndex: number) =>
    isFree(requireDefined(newBlocks[newIndex])) && !movedFrom.has(newIndex);
  const readWords = createWordReader();
  const oldTokens = createTokenCache(oldBlocks, readWords);
  const newTokens = createTokenCache(newBlocks, readWords);
  const words = indexWords(run, isCandidate, newTokens);
  let from = 0;
  for (let deleted = 0; deleted < run.deleted.length; deleted += 1) {
    const oldIndex = requireDefined(run.deleted[deleted]);
    const oldBlock = requireDefined(oldBlocks[oldIndex]);
    if (!isFree(oldBlock) || movedTo.has(oldIndex)) continue;
    const candidates = findCandidates(oldTokens(oldIndex)[1], words, {
      from,
      end: run.inserted.length,
    });
    let diffs = 0;
    for (const inserted of candidates) {
      const newIndex = requireDefined(run.inserted[inserted]);
      if (!isCandidate(newIndex)) continue;
      const oldEntry = oldTokens(oldIndex);
      const newEntry = newTokens(newIndex);
      if (!couldBeSimilar(oldEntry, newEntry)) continue;
      if (!couldBeSimilarInOrder(oldEntry[2], newEntry[2])) continue;
      if (diffs === maxSimilarityDiffs) break;
      diffs += 1;
      const newBlock = requireDefined(newBlocks[newIndex]);
      if (measureSimilarity(oldBlock.text, newBlock.text) < similarityThreshold) continue;
      yield [deleted, inserted] as const;
      from = inserted + 1;
      break;
    }
  }
}
