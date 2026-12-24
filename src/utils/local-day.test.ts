import { describe, expect, it } from 'vitest';
import { readDay } from './local-day.js';

describe('readDay', () => {
  it('UIC-TABLE-2.9 reads a date as its local four-digit day', () => {
    expect(readDay(new Date(2024, 4, 1, 23, 30), undefined)).toBe('2024-05-01');
    const early = new Date(2024, 0, 1);
    early.setFullYear(999);
    expect(readDay(early, undefined)).toBe('0999-01-01');
  });

  it('UIC-TABLE-2.9 gives no day for an invalid date or a year outside 1 to 9999', () => {
    expect(readDay(new Date(Number.NaN), undefined)).toBeNull();
    for (const year of [0, -1, 10_000]) {
      const date = new Date(2024, 0, 1);
      date.setFullYear(year);
      expect(readDay(date, undefined)).toBeNull();
    }
  });
});
