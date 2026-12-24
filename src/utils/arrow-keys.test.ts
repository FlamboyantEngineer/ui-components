import { describe, expect, it } from 'vitest';
import { readInlineKeys, stepIndex } from './arrow-keys.js';

describe('arrow keys along a list', () => {
  it('UIC-BREADCRUMB-2.2 mirrors forward and backward in a right-to-left page', () => {
    expect(readInlineKeys(false)).toEqual({ forward: 'ArrowRight', backward: 'ArrowLeft' });
    expect(readInlineKeys(true)).toEqual({ forward: 'ArrowLeft', backward: 'ArrowRight' });
  });

  it('UIC-BREADCRUMB-2.2 steps without wrapping, and to either end', () => {
    const from = (index: number) => (key: string) => stepIndex(key, { index, count: 3 });
    expect(['ArrowDown', 'ArrowUp', 'Home', 'End'].map(from(1))).toEqual([2, 0, 0, 2]);
    expect(from(2)('ArrowDown')).toBe(2);
    expect(from(0)('ArrowUp')).toBe(0);
    expect(from(1)('ArrowRight')).toBeUndefined();
    expect(stepIndex('ArrowLeft', { index: 1, count: 3 }, readInlineKeys(true))).toBe(2);
  });
});
