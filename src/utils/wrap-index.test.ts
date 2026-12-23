import { expect, it } from 'vitest';
import { wrapIndex } from './wrap-index.js';

it('continues past either end, any number of times', () => {
  expect([-4, -1, 0, 2, 3, 7].map((index) => wrapIndex(index, 3))).toEqual([2, 2, 0, 2, 0, 1]);
});

it('gives 0 for an empty list and for no finite number, and cuts a fraction off', () => {
  expect(wrapIndex(2, 0)).toBe(0);
  expect(wrapIndex(Number.NaN, 3)).toBe(0);
  expect(wrapIndex(Infinity, 3)).toBe(0);
  expect(wrapIndex(1.9, 3)).toBe(1);
});
