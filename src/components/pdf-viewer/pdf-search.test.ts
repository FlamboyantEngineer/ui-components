import { describe, expect, it, vi } from 'vitest';
import {
  createPageRanges,
  createPageText,
  findMatchFrom,
  findTextMatches,
  type PdfMatch,
  type PdfMatchRange,
  type PdfPageText,
} from './pdf-search.js';

/** Every match's ranges by page, with `current` marked, as the viewer draws them. */
function groupWithCurrent(
  texts: readonly PdfPageText[],
  matches: readonly PdfMatch[],
  options: { current: number; highlightAll?: boolean },
) {
  const ranges = createPageRanges(texts, matches, options.highlightAll);
  const groups = new Map<number, readonly PdfMatchRange[]>();
  for (const [pageIndex] of texts.entries()) {
    const pageRanges = ranges(pageIndex, options.current);
    if (pageRanges.length > 0) groups.set(pageIndex, pageRanges);
  }
  return groups;
}

const pages = [
  createPageText({
    items: [
      { str: 'The apple harvest began', hasEOL: true },
      { type: 'beginMarkedContent' },
      { str: 'and the pear', hasEOL: false },
      { str: ' Harvest followed.', hasEOL: true },
    ],
  }),
  createPageText({ items: [{ str: 'No fruit here.', hasEOL: false }] }),
  createPageText({ items: [{ str: 'A late harvest', hasEOL: true }] }),
];

const findTexts = (text: string, query: string, options = {}) =>
  findTextMatches([createPageText({ items: [{ str: text, hasEOL: false }] })], query, options).map(
    ({ start, end }) => text.slice(start, end),
  );

describe('PDF search', () => {
  it('UIC-PDF-VIEWER-5.1 joins a page’s runs with line breaks and finds matches ignoring case', () => {
    expect(pages[0]?.text).toBe('The apple harvest began\nand the pear Harvest followed.\n');
    expect(pages[0]?.starts).toEqual([0, 24, 36]);
    expect(findTextMatches(pages, 'HARVEST')).toEqual([
      { pageIndex: 0, start: 10, end: 17 },
      { pageIndex: 0, start: 37, end: 44 },
      { pageIndex: 2, start: 7, end: 14 },
    ]);
    expect(findTextMatches(pages, '   ')).toEqual([]);
    expect(findTextMatches(pages, 'a.b')).toEqual([]);
  });

  it('UIC-PDF-VIEWER-5.1 matches a phrase across a line break and splits it over its runs', () => {
    const matches = findTextMatches(pages, 'began   and');
    expect(matches).toEqual([{ pageIndex: 0, start: 18, end: 27 }]);
    expect(groupWithCurrent(pages, matches, { current: 0 }).get(0)).toEqual([
      { run: 0, start: 18, end: 23, isCurrent: true },
      { run: 1, start: 0, end: 3, isCurrent: true },
    ]);
  });

  it('UIC-PDF-VIEWER-5.1 splits a match across a large number of text runs', () => {
    const count = 200_000;
    const page = createPageText({
      items: Array.from({ length: count }, () => ({ str: 'a', hasEOL: false })),
    });
    const ranges = groupWithCurrent([page], [{ pageIndex: 0, start: 0, end: count }], {
      current: 0,
    }).get(0);
    expect(ranges).toHaveLength(count);
    expect(ranges?.[0]).toEqual({ run: 0, start: 0, end: 1, isCurrent: true });
    expect(ranges?.at(-1)).toEqual({ run: count - 1, start: 0, end: 1, isCurrent: true });
  });

  it('UIC-PDF-VIEWER-5.1 locates many matches without scanning unrelated text runs', () => {
    const count = 20_000;
    let reads = 0;
    const starts = new Proxy(
      Array.from({ length: count }, (_, index) => index),
      {
        get(target, key, receiver) {
          if (typeof key === 'string' && /^\d+$/.test(key)) reads += 1;
          // oxlint-disable-next-line quality/no-reflect-get -- a Proxy get trap forwards the read unchanged.
          const value: unknown = Reflect.get(target, key, receiver);
          return value;
        },
      },
    );
    const page = { text: 'a'.repeat(count), starts, lengths: Array<number>(count).fill(1) };
    const matches = Array.from({ length: 1000 }, (_, index) => ({
      pageIndex: 0,
      start: index * 20,
      end: index * 20 + 1,
    }));
    const ranges = createPageRanges([page], matches)(0, -1);
    expect(ranges).toHaveLength(matches.length);
    expect(ranges?.[500]).toEqual({ run: 10_000, start: 0, end: 1, isCurrent: false });
    expect(reads).toBeLessThan(count);
  });

  it('UIC-PDF-VIEWER-5.1 keeps match order and skips empty runs at matching boundaries', () => {
    const page = createPageText({
      items: ['', 'ab', '', 'cd'].map((str) => ({ str, hasEOL: false })),
    });
    const ranges = groupWithCurrent(
      [page],
      [
        { pageIndex: 0, start: 2, end: 4 },
        { pageIndex: 0, start: 1, end: 3 },
      ],
      { current: 1 },
    ).get(0);
    expect(ranges).toEqual([
      { run: 3, start: 0, end: 2, isCurrent: false },
      { run: 1, start: 1, end: 2, isCurrent: true },
      { run: 3, start: 0, end: 1, isCurrent: true },
    ]);
  });

  it('UIC-PDF-VIEWER-5.3 starts at the first match on or after a page, wrapping to the first', () => {
    const matches = findTextMatches(pages, 'harvest');
    expect(findMatchFrom(matches, 0)).toBe(0);
    expect(findMatchFrom(matches, 1)).toBe(2);
    expect(findMatchFrom(matches, 3)).toBe(0);
    const ranges = groupWithCurrent(pages, matches, { current: 2 });
    expect(ranges.get(0)?.map((range) => range.isCurrent)).toEqual([false, false]);
    expect(ranges.get(2)).toEqual([{ run: 0, start: 7, end: 14, isCurrent: true }]);
    expect(ranges.has(1)).toBe(false);
  });

  it('UIC-PDF-VIEWER-5.7 matches case, accents and whole words as the options ask', () => {
    const texts = [
      createPageText({
        items: [
          { str: 'Café Pear and pear', hasEOL: true },
          { str: 'cafe\u0301 pears appear', hasEOL: true },
        ],
      }),
    ];
    const found = (query: string, options = {}) =>
      findTextMatches(texts, query, options).map(({ start, end }) =>
        texts[0]?.text.slice(start, end),
      );
    expect(found('pear')).toEqual(['Pear', 'pear', 'pear', 'pear']);
    expect(found('pear', { matchCase: true })).toEqual(['pear', 'pear', 'pear']);
    expect(found('pear', { wholeWords: true })).toEqual(['Pear', 'pear']);
    expect(found('pear', { matchCase: true, wholeWords: true })).toEqual(['pear']);
    expect(found('cafe')).toEqual([]);
    expect(found('cafe', { ignoreAccents: true })).toEqual(['Café', 'cafe\u0301']);
    expect(found('CAFÉ', { ignoreAccents: true, matchCase: true })).toEqual([]);
    expect(found('café', { ignoreAccents: true, wholeWords: true })).toEqual([
      'Café',
      'cafe\u0301',
    ]);
    expect(found('caf', { ignoreAccents: true, wholeWords: true })).toEqual([]);
    expect(found('e pear', { ignoreAccents: true })).toEqual(['é Pear', 'e\u0301 pear']);
  });

  it('UIC-PDF-VIEWER-5.7 finds Korean syllables with either spelling when ignoring accents', () => {
    const word = '한글';
    const decomposed = word.normalize('NFD');
    const mixed = '한' + '글'.normalize('NFD');
    const text = [word, decomposed, mixed].join(' ');
    const page = createPageText({ items: [{ str: text, hasEOL: false }] });
    for (const query of [word, decomposed]) {
      const matches = findTextMatches([page], query, { ignoreAccents: true, wholeWords: true });
      expect(matches.map(({ start, end }) => text.slice(start, end))).toEqual([
        word,
        decomposed,
        mixed,
      ]);
    }
  });

  it('UIC-PDF-VIEWER-5.1 finds letters whatever their composition and never splits one from its mark', () => {
    expect(findTexts('Un cafe\u0301 noir', 'café')).toEqual(['cafe\u0301']);
    expect(findTexts('Un café noir', 'cafe\u0301  NOIR')).toEqual(['café noir']);
    expect(findTexts('Un cafe\u0301 noir', 'cafe')).toEqual([]);
    expect(findTexts('한글', '한글'.normalize('NFD'))).toEqual(['한글']);
    expect(findTexts('Ein \u{1D49C}-Test', '\u{1D49C}-t')).toEqual(['\u{1D49C}-T']);
    expect(findTexts('sea_side sea-side', 'sea-side')).toEqual(['sea-side']);
    expect(findTexts('ΟΔΟΣ', 'οδος')).toEqual(['ΟΔΟΣ']);
    expect(findTexts('Cafe\u0301', 'CAFÉ', { matchCase: true })).toEqual([]);
    expect(findTexts('Cafe\u0301', 'Café', { matchCase: true })).toEqual(['Cafe\u0301']);
  });

  it('UIC-PDF-VIEWER-5.7 finds the Turkish letters of capitals when ignoring accents', () => {
    const page = createPageText({ items: [{ str: 'DİYARBAKIR', hasEOL: false }] });
    expect(findTextMatches([page], 'diyarbakır', { ignoreAccents: true })).toEqual([
      { pageIndex: 0, start: 0, end: 10 },
    ]);
  });

  it('UIC-PDF-VIEWER-5.7 highlights only the current match without highlight all', () => {
    const matches = findTextMatches(pages, 'harvest');
    const ranges = groupWithCurrent(pages, matches, { current: 1, highlightAll: false });
    expect([...ranges.keys()]).toEqual([0]);
    expect(ranges.get(0)).toEqual([{ run: 2, start: 1, end: 8, isCurrent: true }]);
  });

  it('UIC-PDF-VIEWER-5.3 steps to another match drawing only the pages it leaves and reaches', () => {
    const matches = findTextMatches(pages, 'harvest');
    const ranges = createPageRanges(pages, matches);
    const lastOnFirst = ranges(2, 1);
    expect(ranges(0, 1).map((range) => range.isCurrent)).toEqual([false, true]);
    expect(ranges(0, 1)).toBe(ranges(0, 1));
    expect(ranges(2, 2).map((range) => range.isCurrent)).toEqual([true]);
    const firstOnLast = ranges(0, 2);
    expect(firstOnLast.map((range) => range.isCurrent)).toEqual([false, false]);
    expect(ranges(0, 3)).toBe(firstOnLast);
    expect(ranges(2, 0)).toBe(lastOnFirst);
    expect(ranges(1, 2)).toEqual([]);
  });

  it('UIC-PDF-VIEWER-5.3 groups only the pages that ask for their ranges', () => {
    const starts = Array.from({ length: 1000 }, (_, index) => index);
    const page = { text: 'a'.repeat(1000), starts, lengths: Array<number>(1000).fill(1) };
    const many = Array.from({ length: 1000 }, () => page);
    const matches = many.map((_, pageIndex) => ({ pageIndex, start: 0, end: 1 }));
    let reads = 0;
    const counted = many.map(() => ({
      ...page,
      get starts() {
        reads += 1;
        return starts;
      },
    }));
    const ranges = createPageRanges(counted, matches);
    expect(reads).toBe(0);
    expect(ranges(500, 500)).toEqual([{ run: 0, start: 0, end: 1, isCurrent: true }]);
    expect(ranges(501, 500)).toEqual([{ run: 0, start: 0, end: 1, isCurrent: false }]);
    expect(reads).toBeLessThan(100);
  });

  it('UIC-PDF-VIEWER-5.7 folds each page’s accents once, not again for each query', () => {
    const texts = [createPageText({ items: [{ str: 'Café crème brûlée', hasEOL: false }] })];
    findTextMatches(texts, 'creme', { ignoreAccents: true });
    const normalize = vi.spyOn(String.prototype, 'normalize');
    expect(findTextMatches(texts, 'brulee', { ignoreAccents: true })).toHaveLength(1);
    const calls = normalize.mock.calls.length;
    normalize.mockRestore();
    expect(calls).toBe(1);
  });
});
