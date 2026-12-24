import { describe, expect, it, vi } from 'vitest';
import { findFirstIndex } from './find-first-index.js';

describe('findFirstIndex', () => {
  it('finds where a test starts to hold, or the count when it never does', () => {
    for (let count = 0; count < 9; count += 1) {
      for (let first = 0; first <= count; first += 1) {
        expect(findFirstIndex(count, (index) => index >= first)).toBe(first);
      }
    }
  });

  it('asks about few items of a long list', () => {
    const holds = vi.fn((index: number) => index >= 700_000);
    expect(findFirstIndex(1_000_000, holds)).toBe(700_000);
    expect(holds.mock.calls.length).toBeLessThanOrEqual(20);
  });
});
