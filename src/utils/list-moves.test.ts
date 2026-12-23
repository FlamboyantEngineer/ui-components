import { describe, expect, it } from 'vitest';
import { isSamePlace, placeBeside, stepBeside } from './list-moves.js';

const letters = ['a', 'b', 'c', 'd'];
const place = (keys: string[], targetKey: string, position: 'before' | 'after') =>
  placeBeside(letters, { keys, targetKey, position }, (letter) => letter);

describe('list moves', () => {
  it('places the moved items together, in their order, beside the target', () => {
    expect(place(['d', 'a'], 'c', 'before')).toEqual(['b', 'a', 'd', 'c']);
    expect(place(['a'], 'c', 'after')).toEqual(['b', 'c', 'a', 'd']);
    expect(letters).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns the list itself when nothing can move', () => {
    expect(place(['a'], 'z', 'after')).toBe(letters);
    expect(place(['a', 'b'], 'b', 'after')).toBe(letters);
    expect(place(['z'], 'b', 'after')).toBe(letters);
  });

  it('knows a move that leaves the item where it is', () => {
    expect(isSamePlace(letters, { key: 'a', targetKey: 'b', position: 'before' })).toBe(true);
    expect(isSamePlace(letters, { key: 'b', targetKey: 'a', position: 'after' })).toBe(true);
    expect(isSamePlace(letters, { key: 'a', targetKey: 'b', position: 'after' })).toBe(false);
    expect(isSamePlace(letters, { key: 'a', targetKey: 'c', position: 'before' })).toBe(false);
  });

  it('steps an item past its neighbour, and not past either end', () => {
    expect(stepBeside(letters, 'b', -1)).toEqual({ key: 'b', targetKey: 'a', position: 'before' });
    expect(stepBeside(letters, 'b', 1)).toEqual({ key: 'b', targetKey: 'c', position: 'after' });
    expect(stepBeside(letters, 'a', -1)).toBeNull();
    expect(stepBeside(letters, 'd', 1)).toBeNull();
    expect(stepBeside(letters, 'z', 1)).toBeNull();
  });
});
