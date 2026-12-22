import { describe, expect, it } from 'vitest';
import {
  findGutterAxis,
  offsetAxisDomain,
  placeZeroAt,
  replaceAxisRange,
  snapAxisZero,
  zoomAxisDomain,
} from './y-zoom.js';

describe('zoomAxisDomain', () => {
  it('UIC-CHART-15.7 keeps the anchor in place as the domain narrows', () => {
    const next = zoomAxisDomain({
      domain: [0, 10],
      home: [0, 10],
      kind: 'linear',
      factor: 0.5,
      anchor: 8,
    });
    expect(next).toEqual([4, 9]);
  });

  it('UIC-CHART-15.7 zooms a logarithmic axis by decades around the anchor', () => {
    const [low, high] = zoomAxisDomain({
      domain: [1, 10_000],
      home: [1, 10_000],
      kind: 'log',
      factor: 0.5,
      anchor: 100,
    });
    expect(Math.log10(low)).toBeCloseTo(1);
    expect(Math.log10(high)).toBeCloseTo(3);
  });

  it('UIC-CHART-15.7 zooms out of a view that a spike left narrower than the deepest zoom', () => {
    const view = { domain: [0, 1], home: [0, 1e9], kind: 'linear', anchor: 0 } as const;
    expect(zoomAxisDomain({ ...view, factor: 1.25 })).toEqual([0, 1.25]);
    expect(zoomAxisDomain({ ...view, factor: 0.8 })).toEqual([0, 1]);
  });

  it('UIC-CHART-15.7 stops zooming out at the home domain, sliding back inside it', () => {
    expect(
      zoomAxisDomain({ domain: [6, 8], home: [0, 10], kind: 'linear', factor: 1.25, anchor: 8 }),
    ).toEqual([5.5, 8]);
    expect(
      zoomAxisDomain({ domain: [7, 10], home: [0, 10], kind: 'linear', factor: 2, anchor: 10 }),
    ).toEqual([4, 10]);
    expect(
      zoomAxisDomain({ domain: [2, 9], home: [0, 10], kind: 'linear', factor: 1.5, anchor: 5 }),
    ).toEqual([0, 10]);
  });

  it('UIC-CHART-15.7 keeps a wider host range and refuses to zoom past the deepest span', () => {
    expect(
      zoomAxisDomain({ domain: [-10, 20], home: [0, 10], kind: 'linear', factor: 2, anchor: 0 }),
    ).toEqual([-10, 20]);
    expect(
      zoomAxisDomain({
        domain: [5, 5 + 1e-6],
        home: [0, 10],
        kind: 'linear',
        factor: 0.1,
        anchor: 5,
      }),
    ).toEqual([5, 5 + 1e-6]);
  });
});

describe('findGutterAxis', () => {
  it('UIC-CHART-15.7 splits the space left of the plot into one gutter per axis', () => {
    expect(findGutterAxis(10, { plotLeft: 90, count: 3 })).toBe(0);
    expect(findGutterAxis(45, { plotLeft: 90, count: 3 })).toBe(1);
    expect(findGutterAxis(89, { plotLeft: 90, count: 3 })).toBe(2);
    expect(findGutterAxis(-4, { plotLeft: 90, count: 3 })).toBe(0);
    expect(findGutterAxis(90, { plotLeft: 90, count: 3 })).toBeUndefined();
    expect(findGutterAxis(10, { plotLeft: 90, count: 0 })).toBeUndefined();
  });
});

describe('replaceAxisRange', () => {
  it('UIC-CHART-15.7 replaces one axis range and drops an axis back at home', () => {
    const ranges = new Map<string, readonly [number, number]>([
      ['volts', [1, 2]],
      ['i', [0, 1]],
    ]);
    const axis = { key: 'volts', home: [0, 5] as const };
    expect([...replaceAxisRange(ranges, axis, [2, 3])]).toEqual([
      ['volts', [2, 3]],
      ['i', [0, 1]],
    ]);
    expect([...replaceAxisRange(ranges, axis, [0, 5])]).toEqual([['i', [0, 1]]]);
    expect([...ranges]).toHaveLength(2);
  });
});

// An axis drawn from 200 (bottom) up to 0 (top): one pixel is a fiftieth of its span.
const range = [200, 0] as const;

describe('offsetAxisDomain', () => {
  it('UIC-CHART-15.8 slides a linear domain with the pointer, keeping its span, past the data', () => {
    expect(offsetAxisDomain({ domain: [0, 10], kind: 'linear', range, pixels: 40 })).toEqual([
      2, 12,
    ]);
    expect(offsetAxisDomain({ domain: [0, 10], kind: 'linear', range, pixels: -400 })).toEqual([
      -20, -10,
    ]);
  });

  it('UIC-CHART-15.8 slides a logarithmic domain by decades', () => {
    const [low, high] = offsetAxisDomain({ domain: [1, 100], kind: 'log', range, pixels: 100 });
    expect(Math.log10(low)).toBeCloseTo(1);
    expect(Math.log10(high)).toBeCloseTo(3);
  });
});

describe('snapAxisZero', () => {
  it('UIC-CHART-15.8 puts zero on the nearest target within 8 pixels', () => {
    // Zero is drawn at 200 - 6 = 194 for [-0.3, 9.7]; targets at 100 and 190.
    const snapped = snapAxisZero({
      domain: [-0.3, 9.7],
      kind: 'linear',
      range,
      targets: [100, 190],
    });
    expect(snapped.guide).toBe(190);
    expect(snapped.domain[0]).toBeCloseTo(-0.5);
    expect(snapped.domain[1]).toBeCloseTo(9.5);
  });

  it('UIC-CHART-15.8 leaves a domain whose zero is farther than 8 pixels, or on a log axis', () => {
    const far = { domain: [-0.5, 9.5] as const, range, targets: [100, 180] };
    expect(snapAxisZero({ ...far, kind: 'linear' })).toEqual({ domain: far.domain });
    expect(snapAxisZero({ domain: [1, 10], kind: 'log', range, targets: [200] })).toEqual({
      domain: [1, 10],
    });
  });

  it('UIC-CHART-15.8 centers zero exactly at the middle target', () => {
    expect(placeZeroAt(10, range, 100)).toEqual([-5, 5]);
  });
});
