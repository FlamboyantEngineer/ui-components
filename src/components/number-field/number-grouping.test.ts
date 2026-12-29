import { describe, expect, it } from 'vitest';
import { parseLocaleDecimal } from './decimal-locale.js';
import { hasMalformedGrouping } from './number-grouping.js';
import { parseLocaleNumber } from './unit-number.js';

describe('hasMalformedGrouping', () => {
  it('UIC-NUMBER-FIELD-1.2 refuses grouping no locale writes', () => {
    for (const [text, locale] of [
      ['1.5', 'de-DE'],
      ['12.50', 'de-DE'],
      ['1.2345', 'de-DE'],
      ['-1.5', 'es-ES'],
      ['1.5,25', 'it-IT'],
      ['1,5', 'en-US'],
      ['1,23,4567', 'en-IN'],
      ['1 5', 'fr-FR'],
      [',5', 'en-US'],
      ['-,5', 'en-US'],
      [', 5', 'en-US'],
      ['.5', 'de-DE'],
      ["'5", 'de-CH'],
    ] as const) {
      expect(hasMalformedGrouping(text, locale), `${text} in ${locale}`).toBe(true);
    }
  });

  it('UIC-NUMBER-FIELD-1.2 keeps grouping a locale writes, and text without grouping', () => {
    for (const [text, locale] of [
      ['1.234', 'de-DE'],
      ['1.234,5', 'de-DE'],
      ['12.345.678', 'pt-BR'],
      ['1,5', 'de-DE'],
      ['1,234.5', 'en-US'],
      ['12,34,567', 'en-IN'],
      ['1,234,567', 'en-IN'],
      ['1 234,5', 'fr-FR'],
      ['1 234,5', 'fr-FR'],
      ['1.5', 'en-US'],
      ['1.5', 'fr-FR'],
      ['1’234.5', 'de-CH'],
      ['١٬٢٣٤', 'ar-EG'],
      ['€1.234,50', 'de-DE'],
      ['', 'de-DE'],
      [',5', 'de-DE'],
      ['.5', 'en-US'],
      ['21000,', 'en-US'],
      [' 5', 'fr-FR'],
      ['CHF 5', 'de-CH'],
    ] as const) {
      expect(hasMalformedGrouping(text, locale), `${text} in ${locale}`).toBe(false);
    }
  });

  it('UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-9.3 makes the unit and decimal readers refuse it', () => {
    expect(parseLocaleNumber('1.5', 'de-DE')).toBeNaN();
    expect(parseLocaleNumber('1.234,5', 'de-DE')).toBe(1234.5);
    expect(parseLocaleDecimal('1.5', 'de-DE')).toBeNull();
    expect(parseLocaleDecimal('1.234,5', 'de-DE')).toEqual({ value: '1234.5' });
  });
});

describe('signs after the decimal sign', () => {
  it('UIC-NUMBER-FIELD-1.2 refuses a number written in the other grouping convention', () => {
    for (const [text, locale] of [
      ['1,234.5', 'de-DE'],
      ['1.234,5', 'en-US'],
      ['0.5,5', 'en-US'],
      ['1,234.5,6', 'en-US'],
      ['1.5.5', 'en-US'],
      ['1,5 5', 'fr-FR'],
    ] as const) {
      expect(hasMalformedGrouping(text, locale), `${text} in ${locale}`).toBe(true);
    }
    expect(parseLocaleDecimal('1,234.5', 'de-DE')).toBeNull();
    expect(parseLocaleNumber('1.234,5', 'en-US')).toBeNaN();
    expect(parseLocaleNumber('0.5,5', 'en-US')).toBeNaN();
  });

  it('UIC-NUMBER-FIELD-1.2 keeps signs and units after the fraction', () => {
    for (const [text, locale] of [
      ['1 234,5 €', 'fr-FR'],
      ['1 234 €', 'fr-FR'],
      ['1,5 €', 'de-DE'],
      ['12.5 %', 'en-US'],
      ['1.', 'en-US'],
    ] as const) {
      expect(hasMalformedGrouping(text, locale), `${text} in ${locale}`).toBe(false);
    }
  });
});

describe('group sign variants and digits', () => {
  it('UIC-NUMBER-FIELD-1.2 reads either apostrophe as the Swiss group sign', () => {
    const group = new Intl.NumberFormat('de-CH')
      .formatToParts(1234)
      .find((part) => part.type === 'group');
    expect(["'", '’']).toContain(group?.value);
    for (const text of ["1'234.5", '1’234.5']) {
      expect(parseLocaleDecimal(text, 'de-CH'), text).toEqual({ value: '1234.5' });
      expect(parseLocaleNumber(text, 'de-CH'), text).toBe(1234.5);
    }
    expect(hasMalformedGrouping('1’23.5', 'de-CH')).toBe(true);
  });

  it('UIC-NUMBER-FIELD-1.2 counts the digits of the locale numbering system', () => {
    expect(hasMalformedGrouping('一,二三四', 'en-u-nu-hanidec')).toBe(false);
    expect(hasMalformedGrouping('一,二三', 'en-u-nu-hanidec')).toBe(true);
    expect(parseLocaleNumber('一,二三四', 'en-u-nu-hanidec')).toBe(1234);
  });
});

describe('signs a format writes around the number', () => {
  const formatted = [
    ['es-PA', { style: 'currency', currency: 'PAB' }],
    ['si-LK', { style: 'currency', currency: 'LKR' }],
    ['en-US', { style: 'currency', currency: 'XCG' }],
    ['be-BY', { style: 'currency', currency: 'BYN', currencyDisplay: 'narrowSymbol' }],
    ['si-LK', { style: 'unit', unit: 'gram' }],
    ['si-LK', { style: 'unit', unit: 'celsius' }],
  ] as const;

  for (const [locale, options] of formatted) {
    it(`UIC-NUMBER-FIELD-1.2 reads its own text in ${locale} ${JSON.stringify(options)}`, () => {
      for (const value of [5.5, 1234.5, -0.25]) {
        const text = new Intl.NumberFormat(locale, { ...options, minimumFractionDigits: 2 }).format(
          value,
        );
        expect(hasMalformedGrouping(text, locale), text).toBe(false);
        expect(parseLocaleNumber(text, locale, options), text).toBeCloseTo(value);
      }
    });
  }

  it('UIC-NUMBER-FIELD-1.2 refuses no locale its own currency, unit and percent text', () => {
    const locales = Intl.DateTimeFormat.supportedLocalesOf([
      'af',
      'ar',
      'be',
      'bg',
      'bn',
      'cs',
      'da',
      'de',
      'de-CH',
      'el',
      'en',
      'en-IN',
      'es',
      'es-PA',
      'et',
      'fa',
      'fi',
      'fr',
      'fr-CH',
      'he',
      'hi',
      'hu',
      'id',
      'it',
      'ja',
      'ka',
      'kk',
      'ko',
      'lt',
      'lv',
      'mk',
      'mr',
      'ms',
      'my',
      'nb',
      'ne',
      'nl',
      'pl',
      'ps',
      'pt',
      'ro',
      'ru',
      'si',
      'sk',
      'sl',
      'sr',
      'sv',
      'sw',
      'ta',
      'th',
      'tr',
      'uk',
      'ur',
      'uz',
      'vi',
      'zh',
    ]);
    const formats: Intl.NumberFormatOptions[] = [
      {},
      { style: 'percent', minimumFractionDigits: 1 },
      { style: 'currency', currency: 'USD' },
      { style: 'currency', currency: 'EUR' },
      { style: 'unit', unit: 'kilometer' },
      { style: 'unit', unit: 'gram', unitDisplay: 'short' },
    ];
    const refused = locales.flatMap((locale) =>
      formats.flatMap((options) =>
        [5.5, 12_345.75].flatMap((value) => {
          const text = new Intl.NumberFormat(locale, options).format(value);
          return hasMalformedGrouping(text, locale) ? [`${locale}: ${text}`] : [];
        }),
      ),
    );
    expect(refused).toEqual([]);
  });
});
