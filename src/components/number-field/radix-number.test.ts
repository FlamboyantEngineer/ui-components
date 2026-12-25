import { describe, expect, it } from 'vitest';
import { formatRadixNumber, parseRadixNumber } from './radix-number.js';

describe('radix numbers', () => {
  it('UIC-NUMBER-FIELD-4.1 formats and parses signed integers with matching optional prefixes', () => {
    for (const radix of [2, 8, 16] as const) {
      for (const value of [0, 42, -42, Number.MAX_SAFE_INTEGER]) {
        const text = formatRadixNumber(value, radix);
        expect(parseRadixNumber(text, radix)).toBe(value);
        expect(parseRadixNumber(text.toUpperCase(), radix)).toBe(value);
      }
      expect(parseRadixNumber('10', radix)).toBe(radix);
      expect(formatRadixNumber(null, radix)).toBe('');
      expect(parseRadixNumber('  ', radix)).toBeNull();
      expect(parseRadixNumber('1.5', radix)).toBeNaN();
      expect(parseRadixNumber('Infinity', radix)).toBeNaN();
    }
    expect(parseRadixNumber('0x10', 2)).toBeNaN();
    expect(parseRadixNumber('0b2', 2)).toBeNaN();
    expect(parseRadixNumber('0o8', 8)).toBeNaN();
    expect(parseRadixNumber('0x20000000000000', 16)).toBeNaN();
  });

  it('UIC-NUMBER-FIELD-4.1 UIC-NUMBER-FIELD-9.3 reads each typed dash as the hyphen', () => {
    for (const dash of ['\u2212', '\u2012', '\u2013', '\ufe63', '\uff0d']) {
      expect(parseRadixNumber(`${dash}0x1f`, 16)).toBe(-31);
      expect(parseRadixNumber(`${dash}101`, 2)).toBe(-5);
      expect(parseRadixNumber(`5${dash}7`, 8)).toBeNaN();
      expect(parseRadixNumber(`-${dash}7`, 8)).toBeNaN();
    }
  });
});

it('UIC-NUMBER-FIELD-4.1 reads full-width digits an input method types', () => {
  expect(parseRadixNumber('\uff11\uff10', 16)).toBe(16);
  expect(parseRadixNumber('\uff12', 2)).toBeNaN();
});
