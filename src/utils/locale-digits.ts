// Typed digits in the numbering system a locale names (`ar-SA-u-nu-latn`). React Aria reads the
// digits of a locale's other numbering systems too, except where the locale names one.

import { toAsciiDigit } from './ascii-digits.js';
import { getNumberFormat } from './intl-format.js';

const anyDigit = /\p{Nd}/u;

/**
 * A text with every decimal digit of any script written in the numbering system `locale` names with
 * `-nu-`; as it is where the locale names none.
 */
export function toNamedDigits(text: string, locale: string): string {
  if (!anyDigit.test(text) || !new Intl.Locale(locale).numberingSystem) return text;
  const format = getNumberFormat(locale, { useGrouping: false });
  return Array.from(text, (character) =>
    anyDigit.test(character) ? format.format(Number(toAsciiDigit(character))) : character,
  ).join('');
}
