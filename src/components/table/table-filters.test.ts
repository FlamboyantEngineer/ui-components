import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import {
  filterTableRows,
  isEmptyFilterValue,
  listFilterOptions,
  setColumnFilter,
} from './table-filters.js';
import type { TableColumn } from './table-rows.js';

interface Fruit {
  id: string;
  name: string;
  color: string;
  weight: number | null;
  picked: Date | string;
}

const fruit: readonly Fruit[] = Object.freeze([
  { id: 'banana', name: 'Banana', color: 'Yellow', weight: 120, picked: new Date(2026, 9, 2) },
  { id: 'apple', name: 'Apple', color: 'Red', weight: 30, picked: '2026-10-10T08:00:00Z' },
  { id: 'cherry', name: 'Cherry', color: 'Red', weight: null, picked: 'soon' },
  { id: 'lemon', name: 'Lemon', color: 'Yellow', weight: 100, picked: new Date(Number.NaN) },
]);
const columns: TableColumn<Fruit>[] = [
  { id: 'name', header: 'Name', filter: { type: 'text' } },
  { id: 'color', header: 'Color', filter: { type: 'set' } },
  { id: 'weight', header: 'Weight', filter: { type: 'number' } },
  { id: 'picked', header: 'Picked', filter: { type: 'date' } },
];
const ids = (rows: readonly Fruit[]) => rows.map((row) => row.id);

const inYear = (year: number) => {
  const date = new Date(2024, 4, 1, 23, 30);
  date.setFullYear(year);
  return date;
};

const between = (start: string, end: string) =>
  ids(filterTableRows(fruit, { columns, filter: { columns: { picked: { start, end } } } }));

describe('table filter helpers', () => {
  it('UIC-TABLE-2.9 keeps cells containing a text value, ignoring case', () => {
    expect(ids(filterTableRows(fruit, { columns, filter: { columns: { name: 'AN' } } }))).toEqual([
      'banana',
    ]);
    expect(ids(filterTableRows(fruit, { columns, filter: { columns: { weight: '' } } }))).toEqual(
      ids(fruit),
    );
  });

  it('UIC-TABLE-2.9 matches text and query terms whatever their composition, case and accents', () => {
    const spelled: Fruit[] = [
      { id: 'nfd', name: 'Cre\u0300me brule\u0301e', color: 'Gold', weight: 1, picked: 'soon' },
      { id: 'sharp', name: 'STRAẞE', color: 'Grey', weight: 2, picked: 'soon' },
    ];
    const matching = (filter: Parameters<typeof filterTableRows>[1]['filter']) =>
      ids(filterTableRows(spelled, { columns, filter }));
    expect(matching({ columns: { name: 'CRÈME' } })).toEqual(['nfd']);
    expect(matching({ query: 'brûlée crème' })).toEqual(['nfd']);
    expect(matching({ query: 'brulee creme' })).toEqual(['nfd']);
    expect(matching({ columns: { name: 'creme' } })).toEqual(['nfd']);
    expect(matching({ columns: { name: 'straße' } })).toEqual(['sharp']);
    expect(matching({ query: 'straße' })).toEqual(['sharp']);
  });

  it('UIC-TABLE-2.9 keeps number cells inside a range with open bounds', () => {
    const within = (min?: number | null, max?: number | null) =>
      ids(filterTableRows(fruit, { columns, filter: { columns: { weight: { min, max } } } }));
    expect(within(50, 110)).toEqual(['lemon']);
    expect(within(100)).toEqual(['banana', 'lemon']);
    expect(within(null, 30)).toEqual(['apple']);
    expect(within()).toEqual(ids(fruit));
  });

  it('UIC-TABLE-2.9 keeps dates and day-prefixed text on or between the range days', () => {
    expect(between('2026-10-01', '2026-10-05')).toEqual(['banana']);
    expect(between('2026-10-02', '2026-10-10')).toEqual(['banana', 'apple']);
    expect(between('2026-11-01', '2026-11-30')).toEqual([]);
  });

  it('UIC-TABLE-2.9 reads dates as four-digit local days and gives other years none', () => {
    const dated: Fruit[] = [999, 0, 10_000, 2024].map((year) => ({
      id: String(year),
      name: 'Plum',
      color: 'Purple',
      weight: 50,
      picked: inYear(year),
    }));
    const between = (start: string, end: string) =>
      ids(
        filterTableRows(dated, {
          columns,
          filter: { columns: { picked: { start, end } } },
        }),
      );
    expect(between('2024-01-01', '2024-12-31')).toEqual(['2024']);
    expect(between('0999-05-01', '0999-05-01')).toEqual(['999']);
    // 23:30 local time stays on its local day.
    expect(between('2024-05-02', '2024-05-02')).toEqual([]);
  });

  it('UIC-TABLE-2.9 reads a date on its day in the given time zone', () => {
    // 20:00 UTC on 7 March is 8 March in Tokyo and still 7 March in New York.
    const dated: Fruit[] = [
      {
        id: 'late',
        name: 'Fig',
        color: 'Purple',
        weight: 40,
        picked: new Date('2026-03-07T20:00:00Z'),
      },
    ];
    const on = (day: string, timeZone: string) =>
      ids(
        filterTableRows(dated, {
          columns,
          filter: { columns: { picked: { start: day, end: day } } },
          timeZone,
        }),
      );
    expect(on('2026-03-08', 'Asia/Tokyo')).toEqual(['late']);
    expect(on('2026-03-07', 'Asia/Tokyo')).toEqual([]);
    expect(on('2026-03-07', 'America/New_York')).toEqual(['late']);
  });

  it('UIC-TABLE-2.9 keeps cells holding a ticked value of a set', () => {
    expect(
      ids(filterTableRows(fruit, { columns, filter: { columns: { color: ['Red'] } } })),
    ).toEqual(['apple', 'cherry']);
    expect(ids(filterTableRows(fruit, { columns, filter: { columns: { color: [] } } }))).toEqual(
      ids(fruit),
    );
  });

  it('UIC-TABLE-2.9 combines the query with every column value', () => {
    const filter = { query: 'e', columns: { color: ['Yellow'], weight: { max: 110 } } };
    expect(ids(filterTableRows(fruit, { columns, filter }))).toEqual(['lemon']);
    expect(filterTableRows(fruit, { columns, filter: { columns: { unknown: 'x' } } })).toBe(fruit);
  });

  it('UIC-TABLE-2.9 drops values that filter nothing', () => {
    expect(isEmptyFilterValue(undefined)).toBe(true);
    expect(isEmptyFilterValue(' ')).toBe(true);
    expect(isEmptyFilterValue({ min: null })).toBe(true);
    expect(isEmptyFilterValue(['Red'])).toBe(false);
    const filter = setColumnFilter({ query: 'a' }, 'color', ['Red']);
    expect(filter).toEqual({ query: 'a', columns: { color: ['Red'] } });
    expect(setColumnFilter(filter, 'color', [])).toEqual({ query: 'a', columns: {} });
    expect(setColumnFilter(filter, 'color', null)).toEqual({ query: 'a', columns: {} });
  });

  it('UIC-TABLE-2.8 lists a set filter its options, else the sorted distinct values', () => {
    expect(listFilterOptions(fruit, requireDefined(columns[1]), { locale: 'en-US' })).toEqual([
      'Red',
      'Yellow',
    ]);
    expect(
      listFilterOptions(
        fruit,
        { id: 'color', filter: { type: 'set', options: ['Green'] } },
        { locale: 'en-US' },
      ),
    ).toEqual(['Green']);
    expect(listFilterOptions(fruit, requireDefined(columns[2]), { locale: 'en-US' })).toEqual([
      '30',
      '100',
      '120',
    ]);
  });

  it('UIC-TABLE-2.8 lists and filters dates by their day in the time zone', () => {
    const day = (id: string, picked: string) => ({ id, picked: new Date(picked) });
    const rows = [
      day('a', '2026-03-01T09:00:00Z'),
      day('b', '2026-03-01T10:00:00Z'),
      day('c', '2025-04-01T23:30:00Z'),
    ];
    const column = { id: 'picked', filter: { type: 'set' as const } };
    expect(listFilterOptions(rows, column, { locale: 'en-US', timeZone: 'UTC' })).toEqual([
      '2025-04-01',
      '2026-03-01',
    ]);
    expect(listFilterOptions(rows, column, { locale: 'en-US', timeZone: 'Europe/Berlin' })).toEqual(
      ['2025-04-02', '2026-03-01'],
    );
    const kept = filterTableRows(rows, {
      columns: [column],
      filter: { columns: { picked: ['2026-03-01'] } },
      timeZone: 'UTC',
    });
    expect(kept.map((row) => row.id)).toEqual(['a', 'b']);
  });

  it('UIC-TABLE-2.9 reads the day of a text as the filter bar does', () => {
    const texts = {
      written: '2026-03-05',
      spaced: ' 2026-03-05 ',
      wall: '2026-03-05T23:30:00',
      instant: '2026-03-05T23:30:00Z',
      missing: '2026-02-30',
    };
    const rows = Object.entries(texts).map(([id, picked]) => ({
      id,
      name: id,
      color: 'Red',
      weight: 1,
      picked,
    }));
    const on = (day: string) =>
      ids(
        filterTableRows(rows, {
          columns,
          filter: { columns: { picked: { start: day, end: day } } },
          timeZone: 'Asia/Tokyo',
        }),
      );
    expect(on('2026-03-05')).toEqual(['written', 'spaced', 'wall']);
    expect(on('2026-03-06')).toEqual(['instant']);
    expect(on('2026-02-30')).toEqual([]);
  });
});
