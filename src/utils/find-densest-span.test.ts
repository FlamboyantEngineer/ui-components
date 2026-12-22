import { describe, expect, it } from 'vitest';
import { findDensestSpan } from './find-densest-span.js';

describe('findDensestSpan', () => {
  it('UIC-CHART-11.1 UIC-TIMELINE-1.2 keeps the whole span of values within the limit', () => {
    expect(findDensestSpan([], 10)).toBeNull();
    expect(findDensestSpan([5], 10)).toEqual({ first: 5, last: 5 });
    expect(findDensestSpan([9, 0, 10], 10)).toEqual({ first: 0, last: 10 });
  });

  it('UIC-CHART-11.1 UIC-TIMELINE-1.2 takes the stretch holding the most values, the latest on a tie', () => {
    expect(findDensestSpan([-900, 1, 4, 3, 900], 10)).toEqual({ first: 1, last: 4 });
    expect(findDensestSpan([-900, 20], 10)).toEqual({ first: 20, last: 20 });
    expect(findDensestSpan(Array.from({ length: 30 }, (_, day) => day).toReversed(), 10)).toEqual({
      first: 19,
      last: 29,
    });
  });
});
