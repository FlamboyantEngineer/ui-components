import { describe, expect, it } from 'vitest';
import { foldText } from '../../utils/fold-text.js';
import {
  createTextFilter,
  findTermRanges,
  splitMatchTerms,
  textMatchesTerms,
} from './match-ranges.js';

const words =
  'the quick brown fox jumps over the lazy dog and the cat sat on the mat with a hat'.split(' ');
const distinctWords = [...new Set(words)];

/** `count` words of the sample sentence, repeated in order. */
const paragraph = (count: number) =>
  Array.from({ length: count }, (_, index) => words[index % words.length]).join(' ');

/** `count` different words that never occur in the sample sentence. */
const distinctTerms = (count: number) => Array.from({ length: count }, (_, index) => `w${index}x`);

describe('Bounded queries', () => {
  it('UIC-TEXT-MATCH-1.5 splits a pasted paragraph into each distinct word once, in first order', () => {
    expect(splitMatchTerms(paragraph(1000))).toEqual(distinctWords);
    expect(splitMatchTerms('Line LINE line-height')).toEqual(['line', 'height']);
    expect(splitMatchTerms('Café cafe', { ignoreAccents: true })).toEqual(['cafe']);
    expect(splitMatchTerms('Café cafe')).toEqual(['café', 'cafe']);
  });

  it('UIC-TEXT-MATCH-1.5 searches at most 64 distinct terms', () => {
    const query = distinctTerms(16_000).join(' ');
    expect(splitMatchTerms(query)).toEqual(distinctTerms(64));
  });

  it('UIC-TEXT-MATCH-1.5 finds the same ranges for a repeated query as for its distinct words', () => {
    const text = paragraph(5000);
    const repeated = findTermRanges(text, splitMatchTerms(paragraph(4000)));
    const once = findTermRanges(text, distinctWords);
    expect(repeated).toEqual(once);
    // Every word of the text is marked once, by the index of its word in the distinct list.
    expect(repeated).toHaveLength(5000);
    expect(repeated.slice(0, 3)).toEqual([
      { start: 0, end: 3, term: 0 },
      { start: 4, end: 9, term: 1 },
      { start: 10, end: 15, term: 2 },
    ]);
  });

  it('UIC-TEXT-MATCH-1.5 marks a term repeated in the given terms with its first index', () => {
    const terms = ['fox', 'dog', 'FOX', 'fox'];
    expect(findTermRanges('a fox and a dog', terms)).toEqual([
      { start: 2, end: 5, term: 0 },
      { start: 12, end: 15, term: 1 },
    ]);
    expect(textMatchesTerms('a fox and a dog', terms)).toBe(true);
    expect(textMatchesTerms('a fox', ['fox', '', 'fox'])).toBe(false);
  });

  it('UIC-TEXT-MATCH-1.5 searches a text of the query size with a pasted page of distinct terms given', () => {
    const terms = [...distinctTerms(16_000), ...distinctWords];
    const text = `${distinctTerms(70).join(' ')} ${paragraph(16_000)}`;
    const ranges = findTermRanges(text, terms);
    // The first 64 distinct terms are searched; the 65th and later, and every sample word, are not.
    expect(ranges).toHaveLength(64);
    expect(ranges.map(({ term }) => term)).toEqual(Array.from({ length: 64 }, (_, index) => index));
  });
});

describe('Collection filters', () => {
  const cities = ['Málaga', 'New York', 'São Paulo', 'York New Town'];
  const find = (query: string) => {
    const matches = createTextFilter(query);
    return matches && cities.filter((city) => matches(city));
  };

  it('UIC-TEXT-MATCH-1.6 finds every word in any order, without case or accents', () => {
    expect(find('malaga')).toEqual(['Málaga']);
    expect(find('SAO')).toEqual(['São Paulo']);
    expect(find('york  new')).toEqual(['New York', 'York New Town']);
    expect(find('york paulo')).toEqual([]);
  });

  it.each([
    { query: 'กิน', other: 'กัน', script: 'Thai' },
    { query: 'दिन', other: 'दान', script: 'Devanagari' },
    { query: 'பல்', other: 'பால்', script: 'Tamil' },
  ])(
    'UIC-TEXT-MATCH-1.6 UIC-TEXT-MATCH-1.4 keeps the vowel signs of $script, which are no accents',
    ({ query, other }) => {
      expect(createTextFilter(query)?.(query)).toBe(true);
      expect(createTextFilter(query)?.(other)).toBe(false);
      expect(findTermRanges(other, [query], { ignoreAccents: true })).toEqual([]);
      expect(foldText(query)).not.toBe(foldText(other));
    },
  );

  it('UIC-TEXT-MATCH-1.4 marks a Thai letter with its vowel, and finds a word without its tone', () => {
    expect(findTermRanges('กิน', ['ก'], { ignoreAccents: true })).toEqual([
      { start: 0, end: 2, term: 0 },
    ]);
    expect(createTextFilter('มา')?.('ม้า')).toBe(true);
    expect(createTextFilter('שלום')?.('שָׁלוֹם')).toBe(true);
    expect(foldText('ガ')).toBe(foldText('カ'));
  });

  it('UIC-TEXT-MATCH-1.6 filters nothing without a word in the query', () => {
    expect(find('')).toBeNull();
    expect(find('  - ')).toBeNull();
  });

  it.each([
    { query: 'lodz', text: 'Łódź', end: 4 },
    { query: 'soren', text: 'SØREN', end: 5 },
    { query: 'duc', text: 'Đức', end: 3 },
    { query: 'hal', text: 'Ħal Far', end: 3 },
    { query: 'strasse', text: 'straße 4', end: 6 },
    { query: 'STRASSE', text: 'STRAẞE', end: 6 },
    { query: 'łódź', text: 'Lodz', end: 4 },
  ])(
    'UIC-TEXT-MATCH-1.4 UIC-TEXT-MATCH-1.6 finds $text by $query and marks it',
    ({ query, text, end }) => {
      expect(createTextFilter(query)?.(text)).toBe(true);
      expect(foldText(text).startsWith(foldText(query))).toBe(true);
      expect(findTermRanges(text, [query], { ignoreAccents: true })).toEqual([
        { start: 0, end, term: 0 },
      ]);
      expect(findTermRanges(text, [query])).toEqual([]);
    },
  );
});
