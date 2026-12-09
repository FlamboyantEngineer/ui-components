import { describe, expect, it, vi } from 'vitest';
import { compareBlocks, type DocumentBlock } from './compare-blocks.js';
import { diffWords } from './diff.js';

// oxlint-disable-next-line anti-slop/no-module-mocking -- spies on the real word diff, unchanged, to count the diffs a comparison runs; nothing is replaced.
vi.mock('./diff.js', async (importOriginal) => {
  const original = await importOriginal<typeof DiffModule>();
  return { ...original, diffWords: vi.fn(original.diffWords) };
});

// oxlint-disable-next-line import/no-namespace -- the module's whole shape (typeof the namespace) is the type it checks or fakes
import type * as DiffModule from './diff.js';

const vocabulary = [
  'apple pear plum quince cherry orchard ladder basket crate press cider frost',
  'walnut hazel medlar damson sloe rowan elder bramble hedge barrel cellar harvest',
]
  .join(' ')
  .split(' ');

/** The vocabulary's words in an order fixed by `seed`, as a sentence. */
function shuffled(seed: number, words: readonly string[] = vocabulary): string {
  const order = [...words];
  let state = seed;
  for (let index = order.length - 1; index > 0; index -= 1) {
    state = (state * 48_271) % 2_147_483_647;
    const other = state % (index + 1);
    [order[index], order[other]] = [order[other] ?? '', order[index] ?? ''];
  }
  return `${order.join(' ')}.`;
}

const paragraphs = (texts: readonly string[]): DocumentBlock[] =>
  texts.map((text) => ({ type: 'paragraph', text }));

function countDiffs(oldTexts: readonly string[], newTexts: readonly string[]) {
  const diffs = vi.mocked(diffWords);
  diffs.mockClear();
  const { counts } = compareBlocks(paragraphs(oldTexts), paragraphs(newTexts));
  return { counts, diffs: diffs.mock.calls.length };
}

/** Prose of common and rarer words in an order fixed by `seed`, and edits replacing a fifth of it. */
function createProse(seed: number) {
  const common = 'the of and to a in is that it for on with as was by at'.split(' ');
  const rare = Array.from({ length: 2000 }, (_, index) => `w${index.toString(36)}x`);
  let state = seed;
  const next = () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
  const choose = (words: readonly string[]) => words[Math.floor(next() * words.length)] ?? '';
  const pick = () => choose(next() < 0.5 ? common : rare);
  return {
    paragraph: (words: number) => `${Array.from({ length: words }, pick).join(' ')}.`,
    edited: (text: string) =>
      text
        .split(' ')
        .map((word) => (next() < 0.2 ? pick() : word))
        .join(' '),
  };
}

const size = 300;

/** How many inserted blocks a comparison reads, through a proxy that counts index reads. */
const countReads = (count: number) => {
  let reads = 0;
  const newBlocks = new Proxy(
    paragraphs(Array.from({ length: count }, (_, index) => `newword${String(index)}`)),
    {
      get(target, property, receiver) {
        if (typeof property === 'string' && /^\d+$/.test(property)) reads += 1;
        // oxlint-disable-next-line quality/no-reflect-get -- a Proxy get trap forwards the read unchanged.
        return Reflect.get(target, property, receiver) as unknown;
      },
    },
  );
  const oldBlocks = paragraphs(
    Array.from({ length: count }, (_, index) => `oldword${String(index)}`),
  );
  expect(compareBlocks(oldBlocks, newBlocks).counts).toEqual({
    added: count,
    removed: count,
    changed: 0,
    moved: 0,
  });
  return reads;
};

describe('compareBlocks pairing budget', () => {
  it('UIC-REDLINE-COMPARE-1.2 runs a bounded number of word diffs when the same words are reordered', () => {
    // Every block holds the same words, so the word counts cannot rule a pair out: each deleted
    // block runs at most eight diffs, not one per inserted block. A pair whose order happens to
    // keep half the text pairs, as its word diff shows.
    const oldTexts = Array.from({ length: size }, (_, index) => shuffled(index + 1));
    const newTexts = Array.from({ length: size }, (_, index) => shuffled(index + 10_001));
    const { counts, diffs } = countDiffs(oldTexts, newTexts);
    expect(counts.changed).toBeLessThanOrEqual(2);
    expect(counts).toMatchObject({ added: size - counts.changed, removed: size - counts.changed });
    expect(diffs).toBeLessThanOrEqual(size * 8);
  });

  it('UIC-REDLINE-COMPARE-1.2 skips blocks that cannot reach the threshold without a diff', () => {
    const oldTexts = Array.from({ length: size }, (_, index) => shuffled(index + 1));
    const otherWords = 'river stone bridge meadow lantern harbour'.split(' ');
    const newTexts = Array.from({ length: size }, (_, index) =>
      index % 2 === 0 ? shuffled(index + 1, otherWords) : `Note ${index}.`,
    );
    expect(countDiffs(oldTexts, newTexts)).toEqual({
      counts: { added: size, removed: size, changed: 0, moved: 0 },
      diffs: 0,
    });
  });

  it('UIC-REDLINE-COMPARE-1.2 still pairs every lightly edited block with two diffs each', () => {
    const oldTexts = Array.from(
      { length: size },
      (_, index) => `${shuffled(index + 1)} Note ${index}`,
    );
    const newTexts = oldTexts.map((text) => text.replace(/^\w+/, 'chestnut'));
    expect(countDiffs(oldTexts, newTexts)).toEqual({
      counts: { added: 0, removed: 0, changed: size, moved: 0 },
      diffs: size * 2,
    });
  });

  it('UIC-REDLINE-COMPARE-1.2 bounds each similarity diff when long unrelated blocks share common words', () => {
    // 300 words in fixed random orders: every pair shares enough words to pass the word count
    // check, so only the bounded diffs keep this from taking half a minute.
    const words = Array.from({ length: 300 }, (_, index) => `word${String(index)}`);
    const passage = (seed: number) =>
      Array.from({ length: 2 }, (_, part) => shuffled(seed * 2 + part, words).slice(0, -1)).join(
        ' ',
      ) + '.';
    const oldTexts = Array.from({ length: 300 }, (_, index) => passage(index + 1));
    const newTexts = Array.from({ length: 300 }, (_, index) => passage(index + 1001));
    const started = performance.now();
    const { counts } = countDiffs(oldTexts, newTexts);
    expect(performance.now() - started).toBeLessThan(2500);
    expect(counts).toMatchObject({ added: 300, removed: 300, changed: 0 });
  });

  it('UIC-REDLINE-COMPARE-1.2 weighs a bounded number of candidates per block when no words are shared', () => {
    const small = countReads(500);
    const large = countReads(1000);
    expect(large).toBeLessThanOrEqual(2 * small + 100);
    expect(large).toBeLessThan(40 * 1000);
  });

  it('UIC-REDLINE-COMPARE-1.2 still pairs an edited block far past the last pair by a word few blocks share', () => {
    const fresh = Array.from({ length: 200 }, (_, index) => `Fresh note ${String(index)}.`);
    const oldTexts = ['The quince harvest fills the cellar.', 'Closing words.'];
    const newTexts = [...fresh, 'The quince harvest fills the old cellar.', 'Closing words!'];
    const { counts } = countDiffs(oldTexts, newTexts);
    expect(counts).toEqual({ added: 200, removed: 0, changed: 2, moved: 0 });
  });

  it('UIC-REDLINE-COMPARE-1.2 pairs an edited paragraph behind a new paragraph that shares its common words', () => {
    for (const [seed, words] of [40, 150, 400].flatMap((words) =>
      [1, 2, 3, 4, 5].map((seed) => [seed, words] as const),
    )) {
      const text = createProse(seed * 31 + words);
      const old = text.paragraph(words);
      const fresh = [text.paragraph(words)];
      const { counts } = countDiffs(
        ['Opening.', old, 'Closing.'],
        ['Opening.', ...fresh, text.edited(old), 'Closing.'],
      );
      expect(counts).toEqual({ added: 1, removed: 0, changed: 1, moved: 0 });
    }
  });

  it('UIC-REDLINE-COMPARE-1.2 pairs a long paragraph edited in a fifth of its words', () => {
    const text = createProse(11);
    for (const words of [600, 1500]) {
      const old = text.paragraph(words);
      const started = performance.now();
      const { counts } = countDiffs(
        ['Opening.', old, 'Closing.'],
        ['Opening.', text.edited(old), 'Closing.'],
      );
      expect(counts).toEqual({ added: 0, removed: 0, changed: 1, moved: 0 });
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });
});
