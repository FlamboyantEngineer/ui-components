import { describe, expect, it } from 'vitest';
import { isSameList, isSameSet } from './is-same-list.js';

describe('comparing lists and sets', () => {
  it('UIC-COMPOSITION-4.1 compares lists item by item, in order', () => {
    expect(isSameList([1, 2], [1, 2])).toBe(true);
    expect(isSameList([1, 2], [2, 1])).toBe(false);
    expect(isSameList([1, 2], [1])).toBe(false);
    expect(isSameList([1], [1, 2])).toBe(false);
    expect(isSameList(undefined, [])).toBe(false);
    expect(isSameList(['a'], ['A'], (item, other) => item === other?.toLowerCase())).toBe(true);
  });

  it('UIC-COMPOSITION-4.1 compares sets in any order', () => {
    expect(isSameSet(new Set([1, 2]), new Set([2, 1]))).toBe(true);
    expect(isSameSet(new Set([1, 2]), new Set([1, 3]))).toBe(false);
    expect(isSameSet(new Set([1]), new Set([1, 2]))).toBe(false);
  });
});
