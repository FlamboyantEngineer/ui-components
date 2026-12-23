import { describe, expect, it } from 'vitest';
import { createFrameRealm } from '../../../test/frame-realm.js';
import {
  createConditionTest,
  createFilterMatcher,
  matchesFilterCondition,
} from './filter-matching.js';
import type { FilterCondition, FilterField, FilterValue } from './filter-model.js';

const fields = {
  title: { id: 'title', label: 'Title', type: 'text' },
  pages: { id: 'pages', label: 'Pages', type: 'number' },
  published: { id: 'published', label: 'Published', type: 'date' },
  genre: { id: 'genre', label: 'Genre', type: 'choice' },
  readers: { id: 'readers', label: 'Reader', type: 'person' },
  available: { id: 'available', label: 'Available', type: 'boolean' },
} satisfies Record<string, FilterField>;

function test(
  field: keyof typeof fields,
  operator: FilterCondition['operator'],
  value: FilterValue,
) {
  const condition = { field, operator, value };
  return (recordValue: Parameters<typeof matchesFilterCondition>[0]) =>
    matchesFilterCondition(recordValue, condition, fields[field]);
}

/** A test of `published` being `day`, reading days in `timeZone`. */
function onDay(day: string, timeZone: string) {
  const condition: FilterCondition = { field: 'published', operator: 'equals', value: day };
  return createConditionTest(condition, fields.published, { timeZone });
}

describe('filter matching', () => {
  it('UIC-FILTER-BAR-3.1 matches text without case', () => {
    expect(test('title', 'contains', 'SEA')('A Lantern at Sea')).toBe(true);
    expect(test('title', 'not-contains', 'sea')('A Lantern at Sea')).toBe(false);
    expect(test('title', 'equals', 'the salt road')('The Salt Road')).toBe(true);
    expect(test('title', 'not-equals', 'the salt road')('The Salt')).toBe(true);
    expect(test('title', 'starts-with', 'the')('The Salt Road')).toBe(true);
    expect(test('title', 'starts-with', 'salt')('The Salt Road')).toBe(false);
  });

  it('UIC-FILTER-BAR-3.1 folds case and composition the same in every locale', () => {
    expect(test('title', 'contains', 'STRASSE')('Die Straße')).toBe(true);
    expect(test('title', 'equals', 'ΟΔΟΣ')('οδος')).toBe(true);
    expect(test('title', 'equals', 'Cafe\u0301')('CAF\u00c9')).toBe(true);
  });

  it('UIC-FILTER-BAR-3.1 folds a capital ẞ and every sigma, wherever it stands in a word', () => {
    expect(test('title', 'equals', 'strasse')('STRAẞE')).toBe(true);
    expect(test('title', 'contains', 'σ')('ΛΟΓΟΣ')).toBe(true);
    expect(test('title', 'starts-with', 'λογος')('λογοσκοπία')).toBe(true);
    expect(test('title', 'not-contains', 'ς')('ΣΕΙΡΑ')).toBe(false);
  });

  it('UIC-FILTER-BAR-3.1 matches text without accents', () => {
    expect(test('title', 'contains', 'cafe')('Le Café du Coin')).toBe(true);
    expect(test('title', 'equals', 'CAFÉ')('cafe')).toBe(true);
    expect(test('title', 'starts-with', 'ecole')('École normale')).toBe(true);
    expect(test('title', 'contains', 'Muller')('Müller und Söhne')).toBe(true);
    expect(test('title', 'not-contains', 'senor')('El Señor')).toBe(false);
    expect(test('title', 'contains', 'cafe')('Le Bistrot')).toBe(false);
  });

  it('UIC-FILTER-BAR-3.1 passes every record for a date that is not a day or an inverted range', () => {
    expect(test('published', 'equals', 'next week')('2024-03-05')).toBe(true);
    expect(test('pages', 'between', { min: 9, max: 2 })(5)).toBe(true);
    expect(
      test('published', 'between', { start: '2024-05-01', end: '2024-01-01' })('2024-03-05'),
    ).toBe(true);
  });

  it('UIC-FILTER-BAR-3.1 compares text as written, spaces included', () => {
    expect(test('title', 'equals', ' Alpha ')(' alpha ')).toBe(true);
    expect(test('title', 'equals', ' Alpha ')('Alpha')).toBe(false);
    expect(test('title', 'not-equals', ' Alpha ')(' Alpha ')).toBe(false);
    expect(test('title', 'not-equals', ' Alpha ')('Alpha')).toBe(true);
    expect(test('title', 'starts-with', ' Al')(' Alpha')).toBe(true);
    expect(test('title', 'starts-with', ' Al')('Alpha')).toBe(false);
    expect(test('title', 'contains', 'salt ')('The Salt Road')).toBe(true);
    expect(test('title', 'contains', ' salt')('Salt')).toBe(false);
    expect(test('title', 'not-contains', ' salt')('Salt')).toBe(true);
    expect(test('title', 'equals', ' Alpha ')(['Blue', ' ALPHA '])).toBe(true);
    // A blank operand is incomplete: it passes every record.
    expect(test('title', 'equals', '   ')('anything')).toBe(true);
  });

  it('UIC-FILTER-BAR-3.1 compares numbers and inclusive ranges', () => {
    expect(test('pages', 'equals', 300)(300)).toBe(true);
    expect(test('pages', 'not-equals', 300)(300)).toBe(false);
    expect(test('pages', 'less-than', 300)(300)).toBe(false);
    expect(test('pages', 'at-most', 300)(300)).toBe(true);
    expect(test('pages', 'greater-than', 300)(301)).toBe(true);
    expect(test('pages', 'at-least', 300)(299)).toBe(false);
    const between = test('pages', 'between', { min: 100, max: 200 });
    expect([99, 100, 200, 201].map(between)).toEqual([false, true, true, false]);
    // A one-sided range keeps every value on its side of its one end.
    expect([-5, 99, 100, 1e6].map(test('pages', 'between', { min: 100 }))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect([-5, 200, 201].map(test('pages', 'between', { min: null, max: 200 }))).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('UIC-FILTER-BAR-3.1 reads numeric text records as numbers', () => {
    expect(test('pages', 'equals', 300)('300')).toBe(true);
    expect(test('pages', 'equals', 300)(' 300.0 ')).toBe(true);
    expect(test('pages', 'at-least', 100)('2.5e2')).toBe(true);
    expect(test('pages', 'less-than', 0)('-4')).toBe(true);
    expect(test('pages', 'between', { min: 100, max: 200 })(['90', '150'])).toBe(true);
    for (const text of ['', ' ', '300 pages', '1,000', '0x10', 'Infinity', 'NaN'])
      expect(test('pages', 'at-least', 0)(text)).toBe(false);
  });

  it('UIC-FILTER-BAR-3.1 excludes non-finite record numbers from comparisons', () => {
    const positive = test('pages', 'at-least', 1);
    const negative = test('pages', 'at-most', -1);
    for (const value of [Infinity, -Infinity, Number.NaN, '1e999', '-1e999']) {
      expect(positive(value)).toBe(false);
      expect(negative(value)).toBe(false);
    }
  });

  it('UIC-FILTER-BAR-1.2 UIC-FILTER-BAR-3.1 leaves a range with a non-finite bound incomplete', () => {
    const matches = test('pages', 'between', { min: 100, max: Number.NaN });
    expect([99, 100, 101].every(matches)).toBe(true);
  });

  it('UIC-FILTER-BAR-3.1 compares dates by day', () => {
    expect(test('published', 'equals', '2024-03-02')('2024-03-02T23:10:00')).toBe(true);
    expect(test('published', 'equals', '2024-03-02')(new Date(2024, 2, 2, 18))).toBe(true);
    expect(test('published', 'before', '2024-03-02')('2024-03-01')).toBe(true);
    expect(test('published', 'after', '2024-03-02')('2024-03-02')).toBe(false);
    const within = test('published', 'between', { start: '2024-03-01', end: '2024-03-31' });
    expect(['2024-02-29', '2024-03-01', '2024-03-31', '2024-04-01'].map(within)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(test('published', 'after', '2024-03-02')('soon')).toBe(false);
    expect(test('published', 'after', '2024-03-02')(new Date(Number.NaN))).toBe(false);
  });

  it('UIC-FILTER-BAR-3.1 reads a text and a Date of the same instant as the same day', () => {
    const instant = '2024-03-02T23:30:00Z';
    for (const [zone, day] of [
      ['UTC', '2024-03-02'],
      ['Europe/Paris', '2024-03-03'],
      ['America/New_York', '2024-03-02'],
      ['Asia/Tokyo', '2024-03-03'],
    ] as const) {
      expect(onDay(day, zone)(instant)).toBe(true);
      expect(onDay(day, zone)(new Date(instant))).toBe(true);
      expect(onDay(day, zone)('2024-03-03T08:30:00+09:00[Asia/Tokyo]')).toBe(true);
    }
    // A text without an offset is a wall time: its written day in every zone.
    expect(onDay('2024-03-02', 'Asia/Tokyo')('2024-03-02T23:30:00')).toBe(true);
    expect(onDay('2024-03-02', 'Asia/Tokyo')('2024-03-02')).toBe(true);
    // Outside years 1 to 9999 there is no day.
    expect(onDay('9999-12-31', 'Asia/Tokyo')(new Date('9999-12-31T20:00:00Z'))).toBe(false);
  });

  it('UIC-FILTER-BAR-3.1 reads a date text with spaces around it', () => {
    for (const text of [' 2026-03-05', '2026-03-05 ', '\t2026-03-05T08:30:00\n']) {
      expect(onDay('2026-03-05', 'Asia/Tokyo')(text)).toBe(true);
    }
    expect(onDay('2026-03-06', 'Asia/Tokyo')(' 2026-03-05T23:30:00Z ')).toBe(true);
    expect(onDay('2026-03-05', 'Asia/Tokyo')('on 2026-03-05')).toBe(false);
  });

  it('UIC-FILTER-BAR-3.2 reads days in the matcher time zone', () => {
    const matches = createFilterMatcher({
      conditions: [{ field: 'published', operator: 'equals', value: '2024-03-03' }],
      fields: Object.values(fields),
      getValue: (record: { at: string | Date }) => record.at,
      timeZone: 'Asia/Tokyo',
    });
    expect(matches({ at: '2024-03-02T23:30:00Z' })).toBe(true);
    expect(matches({ at: new Date('2024-03-02T23:30:00Z') })).toBe(true);
    expect(matches({ at: '2024-03-02T10:00:00Z' })).toBe(false);
  });

  it('UIC-FILTER-BAR-3.1 compares only real calendar days in text records', () => {
    const after = test('published', 'after', '2023-02-01');
    expect(after('2023-02-29T08:30:00Z')).toBe(false);
    expect(after('2023-99-99')).toBe(false);
    expect(after('2024-02-29T08:30:00Z')).toBe(true);
    expect(test('published', 'before', '0001-01-02')('0000-01-01')).toBe(false);
  });

  it.each([1, 99, 999, 1000, 2024])(
    'UIC-FILTER-BAR-3.1 reads a Date in year %i as the same day as its ISO text',
    (year) => {
      const date = new Date(2000, 0, 2, 12);
      date.setFullYear(year);
      const day = `${String(year).padStart(4, '0')}-01-02`;
      expect(test('published', 'equals', day)(date)).toBe(true);
      expect(test('published', 'equals', day)(day)).toBe(true);
      expect(test('published', 'before', '1000-01-01')(date)).toBe(year < 1000);
      expect(test('published', 'after', '0050-06-01')(date)).toBe(year > 50);
      const within = test('published', 'between', { start: '0001-01-01', end: '0999-12-31' });
      expect(within(date)).toBe(year < 1000);
    },
  );

  it('UIC-FILTER-BAR-3.1 gives a Date outside years 1 to 9999 no day', () => {
    const ancient = new Date(2000, 0, 2);
    ancient.setFullYear(0);
    expect(test('published', 'before', '0001-01-01')(ancient)).toBe(false);
    expect(test('published', 'not-empty', null)(ancient)).toBe(true);
  });

  it('UIC-FILTER-BAR-3.1 matches options, lists, booleans and emptiness', () => {
    expect(test('genre', 'any-of', ['history', 'travel'])('travel')).toBe(true);
    expect(test('genre', 'none-of', ['history', 'travel'])('travel')).toBe(false);
    expect(test('readers', 'any-of', ['jon'])(['maria', 'jon'])).toBe(true);
    expect(test('readers', 'none-of', ['jon'])(['maria', 'jon'])).toBe(false);
    expect(test('readers', 'none-of', ['jon'])([])).toBe(true);
    expect(test('available', 'equals', false)(false)).toBe(true);
    expect(test('available', 'equals', false)(true)).toBe(false);
    for (const empty of [null, undefined, '', []]) {
      expect(test('readers', 'empty', null)(empty)).toBe(true);
      expect(test('readers', 'not-empty', null)(empty)).toBe(false);
    }
    expect(test('readers', 'not-empty', null)(['sam'])).toBe(true);
  });

  it('UIC-FILTER-BAR-3.1 lets an incomplete condition pass every record', () => {
    expect(test('title', 'contains', '')('anything')).toBe(true);
    expect(test('genre', 'any-of', [])(null)).toBe(true);
  });

  it('UIC-FILTER-BAR-3.2 tests a record against every condition on known fields', () => {
    const books = [
      { title: 'The Salt Road', pages: 312, genre: 'history' },
      { title: 'Bread Without Haste', pages: 240, genre: 'cooking' },
      { title: 'Rivers and Bridges', pages: 150, genre: 'travel' },
    ];
    const matches = createFilterMatcher({
      conditions: [
        { field: 'pages', operator: 'at-least', value: 200 },
        { field: 'genre', operator: 'none-of', value: ['cooking'] },
        { field: 'color', operator: 'equals', value: 'red' },
      ],
      fields: Object.values(fields),
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the field ids are the sample record's keys
      getValue: (book: (typeof books)[number], id) => book[id as keyof typeof book],
    });
    expect(books.flatMap((book) => (matches(book) ? [book.title] : []))).toEqual(['The Salt Road']);
    const all = createFilterMatcher({ conditions: [], fields: [], getValue: () => null });
    expect(books.every(all)).toBe(true);
  });
});

describe('filter matching of values from another window', () => {
  it('UIC-FILTER-BAR-3.1 compares a date of a frame by its day, as a local one', () => {
    const realm = createFrameRealm();
    const foreign = new realm.Date(2026, 10, 4, 12);
    expect(test('published', 'equals', '2026-11-04')(foreign)).toBe(true);
    expect(test('published', 'before', '2026-11-04')(foreign)).toBe(false);
    expect(test('published', 'after', '2026-11-03')(foreign)).toBe(true);
    expect(test('published', 'not-empty', '')(foreign)).toBe(true);
    expect(test('published', 'equals', '2026-11-04')(new realm.Date(Number.NaN))).toBe(false);
  });
});
