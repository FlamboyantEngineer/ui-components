import { describe, expect, it } from 'vitest';
import { readCountProp, readFiniteProp, readSizeProp } from './number-props.js';

describe('number props (UIC-COMPOSITION-7.1)', () => {
  it('UIC-COMPOSITION-7.1 reads a size above 0, else the fallback', () => {
    expect(readSizeProp(undefined, 48, 'rowHeight')).toBe(48);
    expect(readSizeProp(36.5, 48, 'rowHeight')).toBe(36.5);
    for (const odd of [0, -1, Number.NaN, Infinity, -Infinity]) {
      expect(readSizeProp(odd, 48, 'rowHeight')).toBe(48);
    }
  });

  it('UIC-COMPOSITION-7.1 reads a finite bound, 0 and below included, else the fallback', () => {
    expect(readFiniteProp(undefined, 180, 'minWidth')).toBe(180);
    for (const bound of [0, -1, 36.5]) expect(readFiniteProp(bound, 180, 'minWidth')).toBe(bound);
    for (const odd of [Number.NaN, Infinity, -Infinity]) {
      expect(readFiniteProp(odd, 180, 'minWidth')).toBe(180);
    }
  });

  it('UIC-COMPOSITION-7.1 reads a count as a whole number in its range', () => {
    const range = { min: 1, max: 3, fallback: 1 };
    expect(readCountProp(undefined, range, 'visibleMonths')).toBe(1);
    expect(readCountProp(2, range, 'visibleMonths')).toBe(2);
    expect(readCountProp(2.7, range, 'visibleMonths')).toBe(2);
    expect(readCountProp(0, range, 'visibleMonths')).toBe(1);
    expect(readCountProp(-1, range, 'visibleMonths')).toBe(1);
    expect(readCountProp(Infinity, range, 'visibleMonths')).toBe(3);
    expect(readCountProp(-Infinity, range, 'visibleMonths')).toBe(1);
    expect(readCountProp(Number.NaN, { min: 1, max: 3, fallback: 2 }, 'visibleMonths')).toBe(2);
  });
});
