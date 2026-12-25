import { describe, expect, it } from 'vitest';
import {
  type NumberFieldUnits,
  parseLocaleNumber,
  parseQuantity,
  toQuantityFormatOptions,
} from './unit-number.js';

const lengths: NumberFieldUnits = { unit: 'mm', conversions: { cm: 10, m: 1000, in: 25.4 } };
const accounting: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'USD',
  currencySign: 'accounting',
};

/** A length as a field in millimetres reads it. */
function read(text: string, locale = 'en-US', options?: Intl.NumberFormatOptions) {
  return parseQuantity(text, lengths, { locale, options });
}

describe('unit numbers', () => {
  it.each(['de-DE', 'fr-FR'])(
    'UIC-NUMBER-FIELD-3.4 preserves decimal commas without grouping in %s',
    (locale) => {
      const options = { useGrouping: false };
      expect(parseLocaleNumber('1,5', locale, options)).toBe(1.5);
      expect(parseLocaleNumber('-1,5', locale, options)).toBe(-1.5);
      expect(parseQuantity('1,5 cm', lengths, { locale, options })).toBe(15);
      expect(parseQuantity('-1,5 cm', lengths, { locale, options })).toBe(-15);
    },
  );

  it('UIC-NUMBER-FIELD-3.4 reads fractional input when formatting hides its decimal separator', () => {
    const options = { useGrouping: false, maximumFractionDigits: 0 };
    expect(parseLocaleNumber('1,5', 'de-DE', options)).toBe(1.5);
    expect(parseLocaleNumber('١٫٥', 'de-DE', { ...options, numberingSystem: 'arab' })).toBe(1.5);
    expect(parseLocaleNumber('1,5', 'de-DE', { style: 'percent', maximumFractionDigits: 0 })).toBe(
      0.015,
    );
  });

  it.each(['en-US', 'fr-FR', 'de-DE'])(
    'UIC-NUMBER-FIELD-3.4 preserves accounting format signs in %s',
    (locale) => {
      const formatter = new Intl.NumberFormat(locale, accounting);
      for (const value of [-1234.5, 1234.5]) {
        const parts = formatter.formatToParts(value);
        const text = parts.map((part) => part.value).join('');
        const withoutCurrency = parts
          .filter((part) => part.type !== 'currency')
          .map((part) => part.value)
          .join('');
        expect(parseLocaleNumber(text, locale, accounting), text).toBe(value);
        expect(parseLocaleNumber(withoutCurrency, locale, accounting), withoutCurrency).toBe(value);
      }
    },
  );

  it('UIC-NUMBER-FIELD-3.4 reads accounting magnitudes, explicit minus and exponent signs', () => {
    expect(parseLocaleNumber('(1.5)', 'en-US', accounting)).toBe(-1.5);
    expect(parseLocaleNumber('-$1.50', 'en-US', accounting)).toBe(-1.5);
    expect(parseLocaleNumber('−1.50', 'en-US', accounting)).toBe(-1.5);
    expect(parseLocaleNumber('(1e-3)', 'en-US', accounting)).toBe(-0.001);
    expect(parseLocaleNumber('(1e+3)', 'en-US', accounting)).toBe(-1000);
    expect(parseQuantity('($1.50) cm', lengths, { locale: 'en-US', options: accounting })).toBe(
      -15,
    );
    expect(parseLocaleNumber('(1.5)', 'en-US')).toBeNaN();
    expect(parseLocaleNumber('(1,5)', 'de-DE', accounting)).toBeNaN();
  });

  it.each([
    '($1.00',
    '$1.00)',
    '(($1.00))',
    '($-1.00)',
    '(+$1.00)',
    '(−1.00)',
    '-($1.00)',
    '(1)(2)',
  ])('UIC-NUMBER-FIELD-3.4 refuses malformed or contradictory accounting signs in %s', (text) => {
    expect(parseLocaleNumber(text, 'en-US', accounting)).toBeNaN();
  });

  it('UIC-NUMBER-FIELD-3.4 reads a typed quantity in the field unit', () => {
    expect(parseQuantity('5cm', lengths, { locale: 'en-US' })).toBe(50);
    expect(parseQuantity(' 5 cm ', lengths, { locale: 'en-US' })).toBe(50);
    expect(parseQuantity('0.1 m', lengths, { locale: 'en-US' })).toBe(100);
    expect(parseQuantity('1.5in', lengths, { locale: 'en-US' })).toBe(38.1);
    expect(parseQuantity('12', lengths, { locale: 'en-US' })).toBe(12);
    expect(parseQuantity('12mm', lengths, { locale: 'en-US' })).toBe(12);
    expect(parseQuantity('-2,5 cm', lengths, { locale: 'fr-FR' })).toBe(-25);
    expect(parseQuantity('1.250,5 mm', lengths, { locale: 'de-DE' })).toBe(1250.5);
    expect(parseQuantity('5 CM', lengths, { locale: 'en-US' })).toBe(50);
    expect(parseQuantity('', lengths, { locale: 'en-US' })).toBeNull();
    expect(parseQuantity('  ', lengths, { locale: 'en-US' })).toBeNull();
  });

  it('UIC-NUMBER-FIELD-3.4 refuses unknown units and malformed numbers', () => {
    for (const text of [
      '5 km',
      '5 parsec',
      'cm',
      '5..0 cm',
      'five cm',
      '5 cm cm',
      '1e400',
      '5 c m',
    ])
      expect(parseQuantity(text, lengths, { locale: 'en-US' }), text).toBeNaN();
  });

  it('UIC-NUMBER-FIELD-3.4 reads locale numbers', () => {
    expect(parseLocaleNumber('1,234.5', 'en-US')).toBe(1234.5);
    expect(parseLocaleNumber('1 234,5', 'fr-FR')).toBe(1234.5);
    expect(parseLocaleNumber('−3', 'en-US')).toBe(-3);
    expect(parseLocaleNumber('1.5e3', 'en-US')).toBe(1500);
    expect(parseLocaleNumber('abc', 'en-US')).toBeNaN();
  });

  it.each(['-', '\u2212', '\u2012', '\u2013', '\ufe63', '\uff0d'])(
    'UIC-NUMBER-FIELD-3.4 reads %s as a minus where a sign may stand, and nowhere else',
    (minus) => {
      for (const text of [`${minus}5cm`, `${minus}5 cm`, ` ${minus} 5 cm `, `${minus}50`]) {
        expect(read(text), text).toBe(-50);
      }
      expect(read(`${minus}1.234,5`, 'de-DE')).toBe(-1234.5);
      expect(read(`${minus}1,5 cm`, 'sv-SE')).toBe(-15);
      expect(read(`\u200e${minus}5 cm`, 'he-IL')).toBe(-50);
      expect(read(`\u061c${minus}١٫٥ cm`, 'ar-EG')).toBe(-15);
      expect(read(`${minus}$1.50`, 'en-US', accounting)).toBe(-1.5);
      expect(read(`$${minus}1.50`, 'en-US', accounting)).toBe(-1.5);
      expect(read(`2e${minus}3 m`)).toBe(2);
      for (const text of [
        `5${minus}7`,
        `5${minus}7 cm`,
        `5 ${minus} 7 cm`,
        `5${minus}`,
        `5 ${minus} cm`,
        `${minus}${minus}5`,
        `${minus}5${minus}7`,
        `+${minus}5`,
        `${minus} cm`,
        minus,
      ]) {
        expect(read(text), text).toBeNaN();
      }
      expect(read(`(${minus}1.50)`, 'en-US', accounting)).toBeNaN();
    },
  );

  it('UIC-NUMBER-FIELD-3.4 leaves an em dash and a hyphen that never breaks unreadable', () => {
    for (const text of ['\u20145 cm', '\u20115 cm']) {
      expect(parseQuantity(text, lengths, { locale: 'en-US' }), text).toBeNaN();
    }
  });

  it('UIC-NUMBER-FIELD-3.4 reads back what the locale and format options write', () => {
    const percent = { style: 'percent' } as const;
    const cases: [string, Intl.NumberFormatOptions | undefined, number][] = [
      ['ar-EG', undefined, -12_345.6],
      ['ar-EG', undefined, 10],
      ['ar-EG', percent, 0.25],
      ['en-US', percent, 0.25],
      ['fr-FR', percent, -1.5],
      ['de-CH', undefined, 1_234_567.5],
      ['hi-IN-u-nu-deva', undefined, 42.5],
      ['en-US', { style: 'currency', currency: 'EUR' }, -3.25],
    ];
    for (const [locale, options, value] of cases) {
      const text = new Intl.NumberFormat(locale, options).format(value);
      expect(parseLocaleNumber(text, locale, options), text).toBe(value);
    }
    expect(parseLocaleNumber('١٢', 'ar-EG')).toBe(12);
    expect(parseLocaleNumber('12', 'ar-EG')).toBe(12);
    expect(parseLocaleNumber('25', 'en-US', percent)).toBe(0.25);
    expect(parseQuantity('١٫٥ cm', lengths, { locale: 'ar-EG' })).toBe(15);
    expect(parseQuantity('٢٥٪ cm', lengths, { locale: 'ar-EG', options: percent })).toBe(2.5);
  });

  it('UIC-NUMBER-FIELD-3.4 drops compact notation from a quantity format and keeps the rest', () => {
    expect(
      toQuantityFormatOptions({
        notation: 'compact',
        compactDisplay: 'short',
        maximumFractionDigits: 1,
      }),
    ).toEqual({ maximumFractionDigits: 1 });
    const kept = { notation: 'scientific', style: 'percent' } as const;
    expect(toQuantityFormatOptions(kept)).toBe(kept);
    expect(toQuantityFormatOptions(undefined)).toBeUndefined();
  });

  it.each([
    ['ar-EG', 'scientific'],
    ['ar-EG', 'engineering'],
    ['fa-IR', 'scientific'],
    ['sv-SE', 'scientific'],
    ['en-US', 'engineering'],
  ] as const)('UIC-NUMBER-FIELD-3.4 reads back %s %s exponents', (locale, notation) => {
    const options = { notation, maximumFractionDigits: 6 } as const;
    const format = new Intl.NumberFormat(locale, options);
    for (const value of [12_000, -12_000, 0.000123, -0.0045, 1.5]) {
      expect(parseLocaleNumber(format.format(value), locale, options)).toBe(value);
    }
    expect(parseLocaleNumber('1.2e4', locale, options)).toBe(12_000);
    expect(parseLocaleNumber('1.2E-4', locale, options)).toBe(0.00012);
  });

  it('UIC-NUMBER-FIELD-3.4 keeps malformed exponents unreadable', () => {
    const options = { notation: 'scientific' } as const;
    for (const text of ['١٫٢أس', 'أس٤', '١٫٢أس٤أس٢', '١٫٢أس--٤', '1.2e']) {
      expect(parseLocaleNumber(text, 'ar-EG', options)).toBeNaN();
    }
  });

  it('UIC-NUMBER-FIELD-3.4 reads a unit written in its singular and plural forms', () => {
    const liters = { style: 'unit', unit: 'liter', unitDisplay: 'long' } as const;
    const hours = { style: 'unit', unit: 'hour', unitDisplay: 'long' } as const;
    for (const [locale, options, value] of [
      ['en-US', liters, 1],
      ['en-US', liters, 2],
      ['en-US', liters, 0.5],
      ['de-DE', hours, 1],
      ['de-DE', hours, 3],
    ] as const) {
      const text = new Intl.NumberFormat(locale, options).format(value);
      expect(parseLocaleNumber(text, locale, options), text).toBe(value);
    }
  });
});

describe('parseQuantity digits and unit spellings', () => {
  const minutes = { unit: 'min', conversions: { h: 60 } };

  it.each([
    ['\uff11\uff12 min', 'ja-JP'],
    ['१२ min', 'hi-IN'],
    ['١٢ min', 'en-US'],
    ['12 MIN', 'tr-TR'],
  ])('UIC-NUMBER-FIELD-3.4 reads %s in %s', (text, locale) => {
    expect(parseQuantity(text, minutes, { locale })).toBe(12);
  });

  it.each(['\u00b5m', '\u03bcm'])(
    'UIC-NUMBER-FIELD-3.4 reads either spelling of the unit %s',
    (unit) => {
      const units = { unit, conversions: { mm: 1000 } };
      expect(parseQuantity('5 \u00b5m', units, { locale: 'en-US' })).toBe(5);
      expect(parseQuantity('5 \u03bcm', units, { locale: 'en-US' })).toBe(5);
    },
  );

  it('UIC-NUMBER-FIELD-3.4 reads a unit whose accent is a character of its own', () => {
    const units = { unit: 'pi\u00e8ce', conversions: {} };
    expect(parseQuantity('5 pie\u0300ce', units, { locale: 'fr-FR' })).toBe(5);
  });
});
