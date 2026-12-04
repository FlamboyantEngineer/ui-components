import { describe, expect, it } from 'vitest';
import { toAsciiDigit, toAsciiDigits } from './ascii-digits.js';

describe('toAsciiDigits', () => {
  it('UIC-MASKED-TEXT-FIELD-2.1 UIC-PIN-INPUT-1.3 writes decimal digits of every script as ASCII digits', () => {
    expect(toAsciiDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(toAsciiDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
    expect(toAsciiDigits('０１２３４５６７８９')).toBe('0123456789');
    expect(toAsciiDigits('०१२३४५६७८९')).toBe('0123456789');
    // The mathematical digits are five runs of ten that touch.
    expect(toAsciiDigits('𝟎𝟗𝟘𝟡𝟬𝟵𝟶𝟿')).toBe('09090909');
    expect(toAsciiDigits('a-١b')).toBe('a-1b');
    expect(toAsciiDigit('x')).toBe('x');
    expect(toAsciiDigit('²')).toBe('²');
  });
});
