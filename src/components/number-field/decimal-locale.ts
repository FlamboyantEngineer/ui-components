// Reading and writing decimal texts in a locale, digit by digit, so no value passes through a number.

import { bidiMarks } from '../../utils/bidi-marks.js';
import { getNumberFormat, normalizeIntlSpaces } from '../../utils/intl-format.js';
import { toCanonicalDecimal } from './decimal.js';
import { readLocaleSigns } from './locale-signs.js';
import { hasMalformedGrouping, isGroupSign } from './number-grouping.js';

/** How a decimal field writes its value. */
export interface DecimalFormatOptions {
  /** Whether the whole part is grouped in thousands (`12,345`). Defaults to `true`. */
  useGrouping?: boolean | undefined;
  /** The fraction digits written at least, padding with zeros (`1.50` with 2). Defaults to 0. */
  minimumFractionDigits?: number | undefined;
}

// Spaces, and the bidi marks right-to-left locales write before a minus sign.
const space = new RegExp(`^[\\s\u00a0\u202f${bidiMarks}]$`);
const minusSigns = /[\u2212\u2012\u2013\ufe63\uff0d]/g;

/**
 * The canonical decimal a locale text spells: `{ value: null }` for empty text, `{ value }` for a
 * decimal, `null` for text that spells none. Group separators (either apostrophe where the locale groups with one), spaces and bidi marks are skipped, the locale's
 * digits and minus signs read as their ASCII forms, and the decimal separator is the locale's (a
 * `.` reads as one too where the locale groups with something else). Grouping no locale writes (`1.5` in German) spells
 * none (`hasMalformedGrouping`).
 */
export function parseLocaleDecimal(text: string, locale: string): { value: string | null } | null {
  if (hasMalformedGrouping(text, locale)) return null;
  const { decimal, group, digits } = readLocaleSigns(locale);
  let plain = '';
  for (const character of text.replaceAll(minusSigns, '-')) {
    const digit = digits.indexOf(character);
    if (digit >= 0) plain += String(digit);
    else if (character === decimal) plain += '.';
    else if (!isGroupSign(character, group) && !space.test(character)) plain += character;
  }
  if (plain === '') return { value: null };
  const value = toCanonicalDecimal(plain);
  return value === null ? null : { value };
}

/**
 * A canonical decimal in the locale: the whole part as `Intl.NumberFormat` writes that exact
 * integer text (its sign and grouping), then the locale's decimal separator and every fraction
 * digit, padded to `minimumFractionDigits`. Nothing is rounded.
 */
export function formatLocaleDecimal(
  value: string,
  locale: string,
  { useGrouping = true, minimumFractionDigits = 0 }: DecimalFormatOptions = {},
): string {
  const [whole = '0', fraction = ''] = value.split('.');
  const padded = fraction.padEnd(minimumFractionDigits, '0');
  const { decimal, digits } = readLocaleSigns(locale);
  // An integer of any length, exactly, and `-0` (the whole part of `-0.5`) with its sign.
  const exact = whole === '-0' ? -0 : BigInt(whole);
  const integer = getNumberFormat(locale, { useGrouping }).format(exact);
  const fractionText = Array.from(padded)
    .map((digit) => digits[Number(digit)] ?? digit)
    .join('');
  return normalizeIntlSpaces(`${integer}${padded ? `${decimal}${fractionText}` : ''}`);
}
