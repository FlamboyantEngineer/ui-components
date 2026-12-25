import { describe, expect, it } from 'vitest';
import { formatLocaleDecimal, parseLocaleDecimal } from './decimal-locale.js';

describe('decimal locale text', () => {
  it('UIC-NUMBER-FIELD-9.3 writes every digit in the locale without rounding', () => {
    expect(formatLocaleDecimal('9007199254740993', 'en-US')).toBe('9,007,199,254,740,993');
    expect(formatLocaleDecimal('-1234.000000000000000000001', 'en-US')).toBe(
      '-1,234.000000000000000000001',
    );
    expect(formatLocaleDecimal('-0.5', 'en-US')).toBe('-0.5');
    expect(formatLocaleDecimal('1234.5', 'de-DE')).toBe('1.234,5');
    expect(formatLocaleDecimal('1234.5', 'fr-FR')).toBe('1 234,5');
    expect(formatLocaleDecimal('1234.5', 'en-US', { useGrouping: false })).toBe('1234.5');
    expect(formatLocaleDecimal('12.5', 'en-US', { minimumFractionDigits: 2 })).toBe('12.50');
    expect(formatLocaleDecimal('12.5', 'ar-EG')).toBe('١٢٫٥');
    // Past the largest number the platform formats as one.
    expect(formatLocaleDecimal(`-${'9'.repeat(310)}.5`, 'en-US', { useGrouping: false })).toBe(
      `-${'9'.repeat(310)}.5`,
    );
  });

  it('UIC-NUMBER-FIELD-9.3 reads separators, digits and minus signs of the locale', () => {
    expect(parseLocaleDecimal('9,007,199,254,740,993', 'en-US')).toEqual({
      value: '9007199254740993',
    });
    expect(parseLocaleDecimal('1.234,50', 'de-DE')).toEqual({ value: '1234.5' });
    expect(parseLocaleDecimal('1 234,5', 'fr-FR')).toEqual({ value: '1234.5' });
    expect(parseLocaleDecimal('1.5', 'fr-FR')).toEqual({ value: '1.5' });
    expect(parseLocaleDecimal('−3.25', 'en-US')).toEqual({ value: '-3.25' });
    expect(parseLocaleDecimal('١٢٫٥', 'ar-EG')).toEqual({ value: '12.5' });
    expect(parseLocaleDecimal('  ', 'en-US')).toEqual({ value: null });
    expect(parseLocaleDecimal('1.', 'en-US')).toEqual({ value: '1' });
    for (const text of ['-', '12abc', '1e5', '1.2.3']) {
      expect(parseLocaleDecimal(text, 'en-US')).toBeNull();
    }
  });

  it.each(['-', '\u2212', '\u2012', '\u2013', '\ufe63', '\uff0d'])(
    'UIC-NUMBER-FIELD-9.3 reads %s before a number as a minus, and nowhere else',
    (minus) => {
      expect(parseLocaleDecimal(`${minus}3.25`, 'en-US')).toEqual({ value: '-3.25' });
      expect(parseLocaleDecimal(`${minus} 3.25`, 'en-US')).toEqual({ value: '-3.25' });
      for (const text of [`5${minus}7`, `5${minus}`, `${minus}${minus}5`, minus]) {
        expect(parseLocaleDecimal(text, 'en-US'), text).toBeNull();
      }
    },
  );

  it('UIC-NUMBER-FIELD-9.3 reads back the negative decimals right-to-left locales write', () => {
    for (const locale of ['he-IL', 'ar', 'ar-EG', 'ar-SA', 'fa-IR', 'ur', 'ps', 'ckb', 'sd']) {
      const text = formatLocaleDecimal('-1234.5', locale);
      expect(parseLocaleDecimal(text, locale), `${locale} ${text}`).toEqual({ value: '-1234.5' });
    }
  });
});

it.each([
  ['\uff11\uff12', 'ja-JP', '12'],
  ['\uff11\uff12\uff0e\uff15', 'ja-JP', '12.5'],
  ['\uff11\uff0c\uff12\uff13\uff14', 'ja-JP', '1234'],
  ['१२', 'hi-IN', '12'],
  ['١٢', 'en-US', '12'],
])('UIC-NUMBER-FIELD-9.3 reads the digits of any script: %s in %s', (text, locale, value) => {
  expect(parseLocaleDecimal(text, locale)).toEqual({ value });
});

it.each(['ccp', 'ff-Adlm', 'en-u-nu-mathsanb', 'zh-u-nu-hanidec'])(
  'UIC-NUMBER-FIELD-9.3 UIC-NUMBER-FIELD-1.2 reads back the thousands it writes in %s',
  (locale) => {
    expect(parseLocaleDecimal(formatLocaleDecimal('1000.5', locale), locale)).toEqual({
      value: '1000.5',
    });
  },
);
