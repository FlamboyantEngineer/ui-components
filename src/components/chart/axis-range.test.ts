import { describe, expect, it } from 'vitest';
import { fillBound, fillRange, findRangeProblem, getBoundFormat, readRange } from './axis-range.js';

describe('UIC-CHART-15.11 Set range model', () => {
  it('fills the bounds with four significant digits, more when the range is narrow', () => {
    expect(fillRange([0, 3.3765])).toEqual([0, 3.377]);
    expect(fillRange([-12.34567, 112.34567])).toEqual([-12.35, 112.3]);
    expect(fillRange([1.00001, 1.00009])).toEqual([1.00001, 1.00009]);
    expect(fillBound(Number.POSITIVE_INFINITY, 1)).toBe(Number.POSITIVE_INFINITY);
  });

  it('fills the bounds of a tiny range with their figures and shows them as such', () => {
    expect(fillRange([1.23456e-25, 5.4321e-25])).toEqual([1.235e-25, 5.432e-25]);
    expect(getBoundFormat([1e-25, 5e-25])).toEqual({ maximumSignificantDigits: 15 });
    expect(getBoundFormat([0, 3.3765])).toBeUndefined();
  });

  it('applies the unrounded visible bound where the typed one is still as filled', () => {
    const shown: [number, number] = [0.123456, 9.87654];
    const filled = fillRange(shown);
    expect(readRange(filled, filled, shown)).toEqual(shown);
    expect(readRange([2, filled[1]], filled, shown)).toEqual([2, shown[1]]);
    expect(readRange([null, 5], filled, shown)).toBeUndefined();
  });

  it('names why a range cannot apply', () => {
    expect(findRangeProblem(undefined, 'linear')).toBe('missing');
    expect(findRangeProblem([Number.NaN, 1], 'linear')).toBe('missing');
    expect(findRangeProblem([2, 2], 'linear')).toBe('order');
    expect(findRangeProblem([0, 10], 'log')).toBe('log');
    expect(findRangeProblem([0, 10], 'linear')).toBeUndefined();
    expect(findRangeProblem([0.1, 10], 'log')).toBeUndefined();
  });
});
