// The signs a locale writes numbers with, which every reader of typed numbers starts from.

import { toAsciiDigits } from '../../utils/ascii-digits.js';
import { getNumberFormat } from '../../utils/intl-format.js';

/**
 * The bidi controls right-to-left locales write around a number's sign (U+061C, U+200E, U+200F),
 * as a character class body. A reader typing a number back leaves them out.
 */
export const bidiMarks = '؜‎‏';

/**
 * The characters people type for a minus beside the hyphen-minus: the minus sign, the figure dash,
 * the en dash, the small hyphen-minus and the full-width hyphen-minus.
 */
const minusSigns = /[\u2212\u2012\u2013\ufe63\uff0d]/g;

/**
 * Text with every character that stands for a minus written as a hyphen-minus. It does not say which
 * of them are signs: the reader refuses one out of place (`5–7`) as it refuses that hyphen.
 */
export function toAsciiMinus(text: string): string {
  return text.replaceAll(minusSigns, '-');
}

/**
 * The minus a locale's format writes, or the hyphen-minus where it writes none, as accounting
 * formats that put a negative number in parentheses.
 */
export function readFormatMinus(locale: string, options?: Intl.NumberFormatOptions): string {
  const parts = getNumberFormat(locale, options).formatToParts(-11_111.5);
  return parts.find((part) => part.type === 'minusSign')?.value ?? '-';
}

/** A locale's decimal and grouping signs and its digits. */
export interface LocaleSigns {
  decimal: string;
  group: string;
  /** The digits, zero to nine: `\p{Nd}` misses some systems' (`一二三` in `hanidec`). */
  digits: readonly string[];
}

const signCache = new Map<string, LocaleSigns>();

/** The parts of a number format that choose its signs; its digit limits may hide them. */
function toSignOptions(options: Intl.NumberFormatOptions): Intl.NumberFormatOptions {
  const { style, currency, currencyDisplay, currencySign, unit, unitDisplay } = options;
  return { style, currency, currencyDisplay, currencySign, unit, unitDisplay };
}

/**
 * The signs of a locale in its own numbering system, or in the one given (`latn`), read once. Some
 * locales write other signs in some formats, so a reader of a format's text gives its `options`:
 * Swiss French writes `12,5` but `12.50 €`, Austrian German `12 345` but `€ 12.345`.
 */
export function readLocaleSigns(
  locale: string,
  numberingSystem?: string,
  options: Intl.NumberFormatOptions = {},
): LocaleSigns {
  const format = {
    ...toSignOptions(options),
    numberingSystem: numberingSystem ?? options.numberingSystem,
  };
  const key = `${locale}|${JSON.stringify(format)}`;
  const cached = signCache.get(key);
  if (cached) return cached;
  const parts = getNumberFormat(locale, { ...format, minimumFractionDigits: 1 }).formatToParts(
    11_111.5,
  );
  const digitFormat = getNumberFormat(locale, {
    numberingSystem: format.numberingSystem,
    useGrouping: false,
  });
  const signs = {
    decimal: parts.find((part) => part.type === 'decimal')?.value ?? '.',
    group: parts.find((part) => part.type === 'group')?.value ?? ',',
    digits: Array.from({ length: 10 }, (_, digit) => digitFormat.format(digit)),
  };
  signCache.set(key, signs);
  return signs;
}

/**
 * Typed text with the digits of every script, those of the locale's own system included, written as
 * ASCII digits, and the full-width full stop and comma an input method types beside its full-width
 * digits as `.` and `,`.
 */
export function toAsciiNumberText(text: string, { digits }: Pick<LocaleSigns, 'digits'>): string {
  const own = Array.from(text, (character) => {
    const digit = digits.indexOf(character);
    return digit < 0 ? character : String(digit);
  });
  return toAsciiDigits(own.join('')).replaceAll('\uff0e', '.').replaceAll('\uff0c', ',');
}
