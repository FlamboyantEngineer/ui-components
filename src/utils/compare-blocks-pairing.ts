// Pairs the similar blocks of a change run in compareBlocks (specs/REDLINE-COMPARE.md,
// UIC-REDLINE-COMPARE-1.2), weighing a bounded number of candidates per block.

import type { DocumentBlock } from './compare-blocks.js';
import { createWordReader, keptCharacters, type WordSequence } from './compare-blocks-likeness.js';
import { type DiffWork, diffWords, splitWords } from './diff.js';
import { requireDefined } from './require-defined.js';

/** The deleted and inserted blocks between two runs of shared blocks, by index. */
interface ChangeRun {
  deleted: readonly number[];
  inserted: readonly number[];
}

/**
 * Both documents' blocks, the blocks already paired as moves (old index ↔ new index), and the
 * work the comparison's similarity diffs may still do together.
 */
interface PairingBlocks<B extends DocumentBlock> {
  oldBlocks: readonly B[];
  newBlocks: readonly B[];
  movedTo: ReadonlyMap<number, number>;
  movedFrom: ReadonlyMap<number, number>;
  pairingWork: DiffWork;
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

/** The most inserted blocks a deleted block considers while looking for its pair, nearest first. */
const maxCandidates = 128;

/**
 * The most candidates a deleted block weighs by the words they share in order, those holding more
 * of its few-held words first: each costs about a diff's reading of the two texts.
 */
const maxWeighed = 2 * maxSimilarityDiffs;

/**
 * The token comparisons one similarity diff may make: twice the square of the two texts' tokens,
 * at least sixteen per character, which lets a pair at the threshold finish, and at most
 * `maxDiffWork`, so no pair blocks the page.
 */
const comparisonsPerCharacter = 16;
const maxDiffWork = 2_000_000;

/**
 * The token comparisons all the similarity diffs of one comparison make together, about a
 * second's work. Once they are spent, a pair is decided by the words the two texts share in order.
 */
export const maxPairingWork = 25_000_000;

/** The most matching word pairs the ordered bound counts, per word of the two texts. */
const matchesPerWord = 32;

/**
 * The fraction of the two texts' characters their word diff keeps, at least, or `null` when the
 * comparison's total ran out before the diff settled. Each diff has its own allowance, so an
 * unrelated candidate weighed first never leaves too little for the real pair; a pair the diff
 * cannot settle within it counts as unlike, never as more alike than it is.
 */
function measureSimilarity(oldText: string, newText: string, total: DiffWork): number | null {
  const length = oldText.length + newText.length;
  if (length === 0) return 1;
  const tokens = splitWords(oldText).length + splitWords(newText).length;
  const own = Math.min(
    maxDiffWork,
    Math.max(comparisonsPerCharacter * length, 2 * tokens * tokens),
  );
  const allowance = Math.min(own, total.remaining);
  const work = { remaining: allowance };
  const kept = diffWords(oldText, newText, work)
    .filter((hunk) => hunk.kind === 'equal')
    .reduce((sum, hunk) => sum + hunk.text.length, 0);
  total.remaining -= allowance - work.remaining;
  if (work.remaining <= 0 && allowance < own) return null;
  return (2 * kept) / length;
}

/**
 * How much of the two texts a word diff likely keeps, as a fraction of their characters, judged
 * from the words they share in order; `null` when the words they share in order, with all the
 * spaces and punctuation of the shorter side, cannot reach the threshold, which rules out texts
 * holding the same words in another order without a diff. `NaN` when counting would cost more
 * than a diff: such a candidate is weighed last.
 */
function likelySimilarity(oldWords: WordSequence, newWords: WordSequence): number | null {
  const maxMatches = matchesPerWord * (oldWords.ids.length + newWords.ids.length);
  const kept = keptCharacters(oldWords, newWords, maxMatches);
  const length = oldWords.length + newWords.length;
  if (kept === null) return Number.NaN;
  if (2 * kept.most < similarityThreshold * length) return null;
  return (2 * kept.likely) / length;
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
 * The run's positions a deleted block considers, from `from` on: the next few after the last pair,
 * and those holding one of its words that few inserted blocks hold, at most `maxCandidates`, the
 * nearest ones. Those holding more of its few-held words come first, then the nearer ones.
 */
function findCandidates(
  counts: TokenCounts,
  words: ReadonlyMap<string, readonly number[]>,
  { from, end }: { from: number; end: number },
): number[] {
  const hits = new Map<number, number>();
  for (let position = from; position < Math.min(end, from + nearbyCandidates); position += 1) {
    hits.set(position, 0);
  }
  for (const token of counts.keys()) {
    const list = words.get(token);
    if (!list || list.length > maxWordBlocks) continue;
    for (const position of list) {
      if (position >= from) hits.set(position, (hits.get(position) ?? 0) + 1);
    }
  }
  return [...hits.keys()]
    .sort((a, b) => a - b)
    .slice(0, maxCandidates)
    .sort((a, b) => (hits.get(b) ?? 0) - (hits.get(a) ?? 0) || a - b);
}

/** An inserted block a deleted block may pair with: run position, index and likely likeness. */
interface Candidate {
  inserted: number;
  newIndex: number;
  likely: number;
}

/**
 * The candidates of a deleted block that its lengths and words do not rule out, among the first
 * `maxWeighed` its shared word counts let through, the likeliest first and, between equals, in the
 * order given.
 */
function rankCandidates(
  oldEntry: readonly [string, TokenCounts, WordSequence],
  positions: readonly number[],
  {
    run,
    isCandidate,
    newTokens,
  }: {
    run: ChangeRun;
    isCandidate: (newIndex: number) => boolean;
    newTokens: ReturnType<typeof createTokenCache>;
  },
): Candidate[] {
  const ranked: Candidate[] = [];
  let weighed = 0;
  for (const inserted of positions) {
    if (weighed === maxWeighed) break;
    const newIndex = requireDefined(run.inserted[inserted]);
    if (!isCandidate(newIndex)) continue;
    const newEntry = newTokens(newIndex);
    if (!couldBeSimilar(oldEntry, newEntry)) continue;
    weighed += 1;
    const likely = likelySimilarity(oldEntry[2], newEntry[2]);
    if (likely !== null) ranked.push({ inserted, newIndex, likely });
  }
  const rank = (candidate: Candidate) => (Number.isNaN(candidate.likely) ? -1 : candidate.likely);
  return ranked.sort((a, b) => rank(b) - rank(a));
}

/**
 * Pairs the deleted and inserted blocks of a run that have no ids and read alike, in order: each
 * deleted block takes a similar inserted block after the last one taken, the likeliest first. It
 * considers only the few inserted blocks right after the last pair and those sharing a word few
 * blocks hold, at most `maxCandidates` of them, so unrelated blocks never form a Cartesian scan.
 * Candidates whose lengths or shared words rule the threshold out are skipped without a diff, a
 * deleted block runs at most `maxSimilarityDiffs` diffs, each within its own allowance, and all
 * the diffs of a comparison within `maxPairingWork`; past it, a pair is decided by the words the
 * texts share in order, so a comparison of documents built from one template stays within about a
 * second, whatever the blocks hold.
 */
export function* pairSimilar<B extends DocumentBlock>(alignment: PairingBlocks<B>, run: ChangeRun) {
  const { oldBlocks, newBlocks, movedTo, movedFrom, pairingWork } = alignment;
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
    const oldEntry = oldTokens(oldIndex);
    const positions = findCandidates(oldEntry[1], words, { from, end: run.inserted.length });
    const ranked = rankCandidates(oldEntry, positions, { run, isCandidate, newTokens });
    for (const { inserted, newIndex, likely } of ranked.slice(0, maxSimilarityDiffs)) {
      const newBlock = requireDefined(newBlocks[newIndex]);
      const similarity =
        pairingWork.remaining > 0
          ? measureSimilarity(oldBlock.text, newBlock.text, pairingWork)
          : null;
      if ((similarity ?? (Number.isNaN(likely) ? 0 : likely)) < similarityThreshold) continue;
      yield [deleted, inserted] as const;
      from = inserted + 1;
      break;
    }
  }
}
