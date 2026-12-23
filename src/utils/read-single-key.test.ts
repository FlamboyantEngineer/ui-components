import { expect, it } from 'vitest';
import { readSingleKey } from './read-single-key.js';

it('reads the one key of a selection, and none from an empty one or from all', () => {
  expect(readSingleKey(new Set([0]))).toBe(0);
  expect(readSingleKey(new Set(['a']))).toBe('a');
  expect(readSingleKey(new Set())).toBeUndefined();
  expect(readSingleKey('all')).toBeUndefined();
});
