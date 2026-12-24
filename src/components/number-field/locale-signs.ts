// The signs a locale writes plain numbers with, which every reader of typed numbers starts from.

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

/** The signs of a locale in its own numbering system, or in the one given (`latn`), read once. */
export function readLocaleSigns(locale: string, numberingSystem?: string): LocaleSigns {
  const key = `${locale}|${numberingSystem ?? ''}`;
  const cached = signCache.get(key);
  if (cached) return cached;
  const parts = getNumberFormat(locale, { numberingSystem }).formatToParts(11_111.5);
  const digitFormat = getNumberFormat(locale, { numberingSystem, useGrouping: false });
  const signs = {
    decimal: parts.find((part) => part.type === 'decimal')?.value ?? '.',
    group: parts.find((part) => part.type === 'group')?.value ?? ',',
    digits: Array.from({ length: 10 }, (_, digit) => digitFormat.format(digit)),
  };
  signCache.set(key, signs);
  return signs;
}
