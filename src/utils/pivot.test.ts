import { describe, expect, it } from 'vitest';
import { pivot, type PivotLayout, type PivotRecord, type PivotRow } from './pivot.js';
import { requireDefined } from './require-defined.js';

const sales = [
  { region: 'North', fruit: 'Apple', year: 2025, boxes: 10, price: 2 },
  { region: 'North', fruit: 'Pear', year: 2024, boxes: 4, price: 3 },
  { region: 'North', fruit: 'Apple', year: 2024, boxes: 6, price: 2.5 },
  { region: 'South', fruit: 'Apple', year: 2025, boxes: 8, price: 1.5 },
  { region: 'South', fruit: 'Plum', year: 2025, boxes: 'n/a', price: 4 },
  { region: '', fruit: 'Pear', year: 2025, boxes: 1, price: null },
];

const layout: PivotLayout = {
  rows: ['region', 'fruit'],
  columns: ['year'],
  values: [{ field: 'boxes' }],
};

const describeRows = (rows: readonly PivotRow[]): unknown[] =>
  rows.map((row) =>
    row.children.length > 0 ? { [String(row.value)]: describeRows(row.children) } : row.value,
  );

describe('pivot', () => {
  it('UIC-PIVOT-TABLE-1.1 groups dates by their day in the time zone, in day order', () => {
    const records = ['2026-03-01T09:00Z', '2026-03-01T10:00Z', '2025-04-04T02:00Z', 'soon'].map(
      (at) => ({ day: new Date(at), value: 1 }),
    );
    const layout: PivotLayout = { rows: ['day'], columns: ['day'], values: [{ field: 'value' }] };
    const result = pivot(records, layout, { locale: 'de', timeZone: 'America/New_York' });
    expect(result.rows.map(({ value, total }) => [value, total[0]])).toEqual([
      ['2025-04-03', 1],
      ['2026-03-01', 2],
      [null, 1],
    ]);
    expect(result.columns.map(({ path }) => path[0])).toEqual(['2025-04-03', '2026-03-01', null]);
    expect(result.totals['["2026-03-01"]']).toEqual([2]);
  });

  it('UIC-PIVOT-TABLE-1.1 groups rows by nested row fields and columns by column fields', () => {
    const result = pivot(sales, layout, 'en-US');
    expect(describeRows(result.rows)).toEqual([
      { North: ['Apple', 'Pear'] },
      { South: ['Apple', 'Plum'] },
      { null: ['Pear'] },
    ]);
    expect(result.columns).toEqual([
      { key: '[2024]', path: [2024] },
      { key: '[2025]', path: [2025] },
    ]);
    const north = requireDefined(result.rows[0]);
    expect(north).toMatchObject({
      key: '["North"]',
      field: 'region',
      value: 'North',
      path: ['North'],
    });
    expect(north.children[0]).toMatchObject({
      key: '["North","Apple"]',
      field: 'fruit',
      path: ['North', 'Apple'],
      cells: { '[2024]': [6], '[2025]': [10] },
      total: [16],
    });
    expect(requireDefined(north.children[1]).cells).toEqual({ '[2024]': [4] });
  });

  it('UIC-PIVOT-TABLE-1.1 orders keys numerically, naturally, false first and empty last', () => {
    const records = [
      { key: 'Item 10' },
      { key: 'item 9' },
      { key: undefined },
      { key: 3 },
      { key: 20 },
      { key: true },
      { key: false },
    ];
    const keys = pivot(records, { rows: ['key'], columns: [], values: [] }, 'en-US').rows.map(
      (row) => row.value,
    );
    expect(keys.slice(0, 2)).toEqual([3, 20]);
    expect(keys.at(-1)).toBeNull();
    expect(keys.indexOf(false)).toBeLessThan(keys.indexOf(true));
    expect(keys.indexOf('item 9')).toBeLessThan(keys.indexOf('Item 10'));
  });

  it.each([
    { mixed: [-10, -2, '-5'] },
    { mixed: [-10, '-5', -2] },
    { mixed: [-2, -10, '-5'] },
    { mixed: [-2, '-5', -10] },
    { mixed: ['-5', -10, -2] },
    { mixed: ['-5', -2, -10] },
  ])('UIC-PIVOT-TABLE-1.1 orders mixed keys on both axes for $mixed', ({ mixed }) => {
    const records = [true, ...mixed, 'Item 10', null, 'item 9', false].map((key) => ({ key }));
    const result = pivot(records, { rows: ['key'], columns: ['key'], values: [] }, 'en-US');
    const order = [-10, -2, '-5', 'item 9', 'Item 10', false, true, null];
    expect(result.rows.map((row) => row.value)).toEqual(order);
    expect(result.columns.map((column) => column.path)).toEqual(order.map((key) => [key]));
  });

  it('UIC-PIVOT-TABLE-1.1 orders text keys in the given locale', () => {
    const records = [{ key: 'ä' }, { key: 'z' }];
    const order = (locale: string) =>
      pivot(records, { rows: ['key'], columns: [], values: [] }, locale).rows.map(
        (row) => row.value,
      );
    expect(order('sv-SE')).toEqual(['z', 'ä']);
    expect(order('en-US')).toEqual(['ä', 'z']);
  });

  it('UIC-PIVOT-TABLE-1.1 reads NaN and infinite values as text, apart from the empty group', () => {
    const records = [
      { kind: null, n: 1 },
      { kind: Number.NaN, n: 2 },
      { kind: Infinity, n: 3 },
      { kind: -Infinity, n: 4 },
    ];
    const result = pivot(
      records,
      {
        rows: ['kind'],
        columns: [],
        values: [{ field: 'n', aggregate: 'count' }],
      },
      'en-US',
    );
    expect(result.rows.map((row) => row.value)).toEqual(['-Infinity', 'Infinity', 'NaN', null]);
    expect(new Set(result.rows.map((row) => row.key)).size).toBe(4);
  });

  it('UIC-PIVOT-TABLE-1.2 aggregates a large group without a function-argument limit', () => {
    const records = Array.from({ length: 200_000 }, (_, value) => ({ value }));
    const result = pivot(
      records,
      {
        rows: [],
        columns: [],
        values: [
          { field: 'value', aggregate: 'min' },
          { field: 'value', aggregate: 'max' },
          { field: 'value', aggregate: 'average' },
        ],
      },
      'en-US',
    );
    expect(result.grandTotal).toEqual([0, 199_999, 99_999.5]);
  });

  it('UIC-PIVOT-TABLE-1.2 keeps an average finite when its intermediate sum overflows', () => {
    const max = Number.MAX_VALUE;
    for (const [values, mean] of [
      [[max, max, max], max],
      [[-max, -max, -max], -max],
      [[max, max, -max, -max], 0],
    ] as const) {
      const result = pivot(
        values.map((value) => ({ value })),
        { rows: [], columns: [], values: [{ field: 'value', aggregate: 'average' }] },
        'en-US',
      );
      expect(result.grandTotal).toEqual([mean]);
    }
  });

  it('UIC-PIVOT-TABLE-1.2 aggregates by sum, count, min, max, average or a function', () => {
    const result = pivot(
      sales,
      {
        rows: ['region'],
        columns: [],
        values: [
          { field: 'boxes', aggregate: 'sum' },
          { field: 'boxes', aggregate: 'count' },
          { field: 'price', aggregate: 'min' },
          { field: 'price', aggregate: 'max' },
          { field: 'price', aggregate: 'average' },
          { field: 'fruit', aggregate: (values) => new Set(values).size },
        ],
      },
      'en-US',
    );
    expect(result.columns).toEqual([{ key: '[]', path: [] }]);
    const [north, south, empty] = result.rows;
    expect(requireDefined(north).total).toEqual([20, 3, 2, 3, 2.5, 2]);
    expect(requireDefined(south).total).toEqual([8, 2, 1.5, 4, 2.75, 2]);
    expect(requireDefined(empty).total).toEqual([1, 1, null, null, null, 1]);
    expect(
      pivot([{ x: 'a' }], { rows: [], columns: [], values: [{ field: 'x' }] }, 'en-US').grandTotal,
    ).toEqual([null]);
  });

  it('UIC-PIVOT-TABLE-1.3 computes row, column and grand totals from the records', () => {
    const result = pivot(
      sales,
      {
        rows: ['region'],
        columns: ['year'],
        values: [{ field: 'price', aggregate: 'average' }],
      },
      'en-US',
    );
    expect(requireDefined(result.rows[0]).total).toEqual([2.5]);
    expect(result.totals).toEqual({ '[2024]': [2.75], '[2025]': [2.5] });
    expect(result.grandTotal).toEqual([2.6]);
    const empty = pivot([], layout, 'en-US');
    expect(empty).toEqual({ rows: [], columns: [], totals: {}, grandTotal: [null] });
  });

  it("UIC-PIVOT-TABLE-1.1 UIC-PIVOT-TABLE-1.2 reads only a record's own fields", () => {
    const seen: unknown[][] = [];
    const layout: PivotLayout = {
      rows: ['constructor'],
      columns: ['__proto__'],
      values: [
        { field: 'toString', aggregate: 'count' },
        { field: 'valueOf', aggregate: 'sum' },
        { field: 'hasOwnProperty', aggregate: (values) => (seen.push([...values]), 0) },
      ],
    };
    const missing = pivot([{}, {}], layout, 'en-US');
    expect(missing.rows.map((row) => row.value)).toEqual([null]);
    expect(missing.columns).toEqual([{ key: '[null]', path: [null] }]);
    expect(missing.grandTotal).toEqual([0, null, 0]);
    // Every group, total and grand total hands the function both records' missing values.
    expect(seen).toContainEqual([undefined, undefined]);
    expect(seen.flat().filter((value) => value !== undefined)).toEqual([]);

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a null-prototype or parsed record checks that inherited keys are never read as entries
    const bare = Object.assign(Object.create(null) as PivotRecord, {
      constructor: 'Bare',
      valueOf: 2,
    });
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- JSON.parse is the one way to make an own `__proto__` entry; the literal is the record type
    const own = JSON.parse(
      '{"constructor":"Real","__proto__":"Own","toString":10,"valueOf":3,"hasOwnProperty":1}',
    ) as PivotRecord;
    const present = pivot([own, bare], layout, 'en-US');
    expect(present.rows.map((row) => row.value)).toEqual(['Bare', 'Real']);
    expect(present.columns.map((column) => column.path)).toEqual([['Own'], [null]]);
    expect(present.grandTotal).toEqual([1, 5, 0]);
  });
});
