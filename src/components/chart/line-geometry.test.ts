import { describe, expect, it } from 'vitest';
import { readTimeInstant } from '../../utils/read-time-instant.js';
import { toValueIdentity } from './chart-identity.js';
import {
  createLineValueScale,
  type LineGeometryInput,
  resolveLineGeometry,
} from './line-geometry.js';
import { createLineXReader } from './line-x-axis.js';

const base = {
  width: 120,
  height: 120,
  margin: { top: 10, right: 10, bottom: 10, left: 10 },
  timeZone: 'UTC',
  locale: 'en-US',
} satisfies Partial<LineGeometryInput>;

// 100 pixels wide: 201 points is dense, 200 is not.
const run = (count: number) =>
  Array.from({ length: count }, (_, x) => ({ x: x / count, y: (x * 7) % 11 }));

const lay = (count: number, downsample?: boolean) =>
  resolveLineGeometry({
    ...base,
    downsample,
    series: [{ series: 0, id: 's', points: run(count) }],
  }).lines[0]?.points ?? [];

describe('resolveLineGeometry', () => {
  it('UIC-CHART-6.3 spans a large series without a function-argument limit', () => {
    const input = {
      ...base,
      series: [
        {
          series: 0,
          id: 0,
          points: Array.from({ length: 200_000 }, (_, x) => ({ x, y: x - 100_000 })),
        },
      ],
    };
    const scale = createLineValueScale(input, { top: 10, bottom: 110, left: 10, right: 110 });
    expect(scale.domain).toEqual([-100_000, 100_000]);
  });

  it('UIC-CHART-6.1 UIC-CHART-6.2 draws numeric x values in order, with an area toward zero', () => {
    const geometry = resolveLineGeometry({
      ...base,
      series: [
        {
          series: 0,
          id: 0,
          points: [
            { x: 2, y: 10 },
            { x: 0, y: 0 },
            { x: 4, y: 5 },
            { x: 'late', y: 7 },
          ],
        },
      ],
    });
    const [line] = geometry.lines;
    expect(line?.line).toBe('M10,110L60,10L110,60');
    expect(line?.area).toBe('M10,110L60,10L110,60L110,110L10,110Z');
    expect(line?.points.map((point) => [point.key, point.at, point.value])).toEqual([
      [toValueIdentity(0, '[0,0]'), 0, 0],
      [toValueIdentity(0, '[2,0]'), 2, 10],
      [toValueIdentity(0, '[4,0]'), 4, 5],
    ]);
    expect(geometry.xAxis.ticks.map((tick) => tick.label)).toEqual(['0', '2', '4']);
    expect(geometry.xAxis.format(1500)).toBe('1,500');
    expect(geometry.yTicks.map((tick) => tick.value)).toEqual([0, 5, 10]);
  });

  it('UIC-CHART-6.2 breaks the line at values that are not finite numbers', () => {
    const geometry = resolveLineGeometry({
      ...base,
      series: [
        {
          series: 1,
          id: 1,
          points: [
            { x: 0, y: 1 },
            { x: 1, y: Number.NaN },
            { x: 2, y: 3 },
          ],
        },
      ],
    });
    const [line] = geometry.lines;
    expect(line?.line.match(/M/g)).toHaveLength(2);
    expect(line?.points.map((point) => point.key)).toEqual([
      toValueIdentity(1, '[0,0]'),
      toValueIdentity(1, '[2,0]'),
    ]);
  });

  it.each([
    ['an unreadable date', ['2026-01-01', '2026-01-02', 'not-a-date']],
    ['a number on a date axis', ['2026-01-01', '2026-01-02', 7]],
    ['a text value on a number axis', [1, 2, '2026-01-03']],
    ['a number that is not finite', [1, 2, Number.NaN]],
  ] as const)('UIC-CHART-6.3 leaves %s out of the value axis', (_, xs) => {
    const geometry = resolveLineGeometry({
      ...base,
      series: [
        {
          series: 0,
          id: 0,
          points: [
            { x: xs[0], y: 1 },
            { x: xs[1], y: 2 },
            { x: xs[2], y: 1e9 },
          ],
        },
      ],
    });
    expect(geometry.yTicks.at(-1)?.value).toBe(2);
    expect(geometry.lines[0]?.points.map((point) => point.y)).toEqual([60, 10]);
  });

  it('UIC-CHART-6.5 breaks at runs of nulls, keeps point identities and connects on request', () => {
    const points = [
      { x: 0, y: -2 },
      { x: 1, y: null },
      { x: 1, y: null },
      { x: 2, y: null },
      { x: 3, y: -6 },
    ];
    const input = { ...base, series: [{ series: 0, id: 'a', points }] };
    const broken = resolveLineGeometry(input);
    const connected = resolveLineGeometry({ ...input, connectsMissing: true });
    expect(broken.lines[0]?.line.match(/M/g)).toHaveLength(2);
    expect(broken.lines[0]?.area.match(/Z/g)).toHaveLength(2);
    expect(connected.lines[0]?.line.match(/M/g)).toHaveLength(1);
    expect(connected.lines[0]?.area).not.toMatch(/NaN|Infinity/);
    expect(broken.lines[0]?.points.map((point) => point.key)).toEqual([
      toValueIdentity('a', '[0,0]'),
      toValueIdentity('a', '[3,0]'),
    ]);
    expect(connected.lines[0]?.points.map((point) => point.key)).toEqual(
      broken.lines[0]?.points.map((point) => point.key),
    );
    expect(broken.yTicks[0]?.value).toBe(-6);
    expect(broken.yTicks.at(-1)?.value).toBe(0);
  });

  it('UIC-CHART-6.2 UIC-CHART-6.3 keeps a missing value at a readable x as a break', () => {
    const geometry = resolveLineGeometry({
      ...base,
      series: [
        {
          series: 0,
          id: 0,
          points: [
            { x: 0, y: 4 },
            { x: 1, y: Number.NaN },
            { x: 2, y: 2 },
            { x: 'late', y: 100 },
          ],
        },
      ],
    });
    expect(geometry.yTicks.at(-1)?.value).toBe(4);
    expect(geometry.lines[0]?.line.match(/M/g)).toHaveLength(2);
  });

  it('UIC-CHART-6.3 keeps a fixed range and an all-unreadable series apart from this', () => {
    const fixed = createLineValueScale(
      {
        ...base,
        maxValue: 50,
        series: [
          {
            series: 0,
            id: 0,
            points: [
              { x: 0, y: 1 },
              { x: 'late', y: 1e9 },
            ],
          },
        ],
      },
      { top: 10, right: 110, bottom: 110, left: 10 },
    );
    expect(fixed.domain).toEqual([0, 50]);
    const unreadable = resolveLineGeometry({
      ...base,
      series: [{ series: 0, id: 0, points: [{ x: 'late', y: 1e9 }] }],
    });
    expect(unreadable.lines[0]?.points).toEqual([]);
    expect(unreadable.yTicks.at(-1)?.value).toBeLessThanOrEqual(1);
  });

  it('UIC-CHART-6.3 rounds only the open end of a half-fixed range, in increasing order', () => {
    const plot = { top: 10, right: 110, bottom: 110, left: 10 };
    const series = [
      {
        series: 0,
        id: 0,
        points: [
          { x: 0, y: 12 },
          { x: 1, y: 97 },
        ],
      },
    ];
    expect(createLineValueScale({ ...base, minValue: 0, series }, plot).domain).toEqual([0, 100]);
    expect(createLineValueScale({ ...base, maxValue: 99, series }, plot).domain).toEqual([0, 99]);
    // A bound past the data never reverses the scale.
    const past = createLineValueScale({ ...base, minValue: 200, series }, plot);
    expect(past.domain[0]).toBeLessThan(past.domain[1]);
    expect(past.domain[1]).toBe(200);
  });

  it('UIC-CHART-6.3 keeps values beyond a fixed range at its edges', () => {
    const geometry = resolveLineGeometry({
      ...base,
      minValue: 0,
      maxValue: 5,
      series: [
        {
          series: 0,
          id: 0,
          points: [
            { x: 0, y: 2.5 },
            { x: 1, y: 10 },
          ],
        },
      ],
    });
    expect(geometry.lines[0]?.points.map((point) => point.y)).toEqual([60, 10]);
    expect(geometry.yTicks.map((tick) => tick.value)).toEqual([0, 2, 4]);
  });

  it('UIC-CHART-6.1 UIC-SCALES-2.4 reads dates on a time axis in its time zone', () => {
    const geometry = resolveLineGeometry({
      ...base,
      width: 420,
      series: [
        {
          series: 0,
          id: 0,
          points: [
            { x: '2026-03-31', y: 2 },
            { x: '2026-03-01', y: 1 },
          ],
        },
      ],
    });
    expect(geometry.lines[0]?.points.map((point) => [point.at, point.x])).toEqual([
      ['2026-03-01', 10],
      ['2026-03-31', 410],
    ]);
    expect(geometry.xAxis.ticks.map((tick) => tick.label)).toEqual([
      'Mar 1',
      'Mar 8',
      'Mar 15',
      'Mar 22',
      'Mar 29',
    ]);
    expect(geometry.xAxis.format('2026-03-01')).toBe('Mar 1, 2026');
    expect(geometry.xAxis.format('2026-03-01T12:30:00Z')).toMatch(/^Mar 1, 2026, 12:30\sPM$/);
    expect(geometry.xAxis.format('not a date')).toBe('');
    expect(geometry.xAxis.read(3)).toBeNaN();
  });
  it('UIC-CHART-6.1 UIC-SCALES-2.4 labels a narrow chart of one work week', () => {
    const geometry = resolveLineGeometry({
      ...base,
      width: 300,
      series: [
        {
          series: 0,
          id: 0,
          points: ['2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-10'].map(
            (x, y) => ({ x, y }),
          ),
        },
      ],
    });
    expect(geometry.xAxis.ticks.map((tick) => tick.label)).toEqual(['Jan 6', 'Jan 8', 'Jan 10']);
  });

  it('UIC-CHART-6.1 UIC-CHART-6.2 reads each source coordinate a bounded number of times before ordering', () => {
    const count = 1000;
    let reads = 0;
    const points = Array.from({ length: count }, (_, index) => ({
      get x() {
        reads++;
        return (index * 37) % count;
      },
      y: index,
    }));
    const series = [{ series: 0, id: 0, points }];
    const readX = createLineXReader(series, 'UTC');
    reads = 0;
    const geometry = resolveLineGeometry({ ...base, downsample: false, series, readX });
    expect(geometry.lines[0]?.points.map(({ at }) => at)).toEqual(
      Array.from({ length: count }, (_, x) => x),
    );
    expect(reads).toBeLessThanOrEqual(count * 4);
  });

  it('UIC-CHART-6.1 converts each date once per series and time zone, whatever the box size', () => {
    const texts: string[] = [];
    const readText = (text: string, timeZone: string) => {
      texts.push(text);
      return readTimeInstant(text, timeZone);
    };
    const days = Array.from({ length: 50 }, (_, day) => ({
      x: new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10),
      y: day,
    }));
    const series = [
      { series: 0, id: 'a', points: days },
      { series: 1, id: 'b', points: days.map(({ x }) => ({ x, y: 1 })) },
    ];
    const readX = createLineXReader(series, 'America/New_York', readText);
    const at = (width: number) =>
      resolveLineGeometry({ ...base, width, timeZone: 'America/New_York', series, readX });
    const narrow = at(120);
    const wide = at(240);
    expect(texts).toHaveLength(days.length);
    expect(new Set(texts).size).toBe(days.length);
    expect(wide.lines[0]?.points[0]?.position).toBe(Date.parse('2026-01-01T05:00:00Z'));
    expect(wide.lines[0]?.points.at(-1)?.x).toBeGreaterThan(narrow.lines[0]?.points.at(-1)?.x ?? 0);
  });
  it('UIC-CHART-6.6 by itself draws a dense run within four points per pixel column, keeping identities', () => {
    expect(lay(200)).toHaveLength(200);
    expect(lay(20_000).length).toBeLessThanOrEqual(4 * 101);
    expect(lay(20_000, false)).toHaveLength(20_000);
    const kept = lay(20_000);
    const every = new Map(lay(20_000, false).map((point) => [point.key, point.at]));
    expect(kept.every((point) => every.get(point.key) === point.at)).toBe(true);
    expect(kept.map((point) => point.index)).toEqual(kept.map((_, index) => index));
  });

  it('UIC-CHART-6.6 names repeated x values in order, sorted or not', () => {
    const points = [
      { x: 2, y: 1 },
      { x: 1, y: 2 },
      { x: 2, y: 3 },
      { x: 1, y: 4 },
    ];
    const keys = (input: typeof points) =>
      resolveLineGeometry({
        ...base,
        series: [{ series: 0, id: 's', points: input }],
      }).lines[0]?.points.map((point) => `${point.key} ${point.value}`);
    expect(keys(points)).toEqual([
      '["string","s"]|[1,0] 2',
      '["string","s"]|[1,1] 4',
      '["string","s"]|[2,0] 1',
      '["string","s"]|[2,1] 3',
    ]);
  });
});
