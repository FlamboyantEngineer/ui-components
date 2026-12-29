// Whether typed digit grouping is one a person could have meant as grouping.

import { type LocaleSigns, readLocaleSigns, toAsciiNumberText } from './locale-signs.js';

// Spaces, as space-grouping locales group with a no-break or narrow no-break space that people type
// as an ordinary one.
const space = /\s/u;
const asciiDigit = /\d/;
// The apostrophes Swiss grouping is written with: runtimes differ in which one they emit, and
// people type either.
const apostrophes = new Set(["'", '’']);

/** Whether a character groups digits in a locale that groups with `group`. */
export function isGroupSign(character: string, group: string): boolean {
  if (character === group) return true;
  if (space.test(group)) return space.test(character);
  return apostrophes.has(group) && apostrophes.has(character);
}

/**
 * Whether a grouping or second decimal sign is followed by more digits after the first decimal
 * sign (`1,234.5` in German, `0.5,5` in English): a number written in the other convention, which
 * would otherwise read a thousand times too small.
 */
function hasSignInFraction(fraction: string, signs: LocaleSigns): boolean {
  let afterSign = false;
  for (const character of fraction) {
    const isDigit = asciiDigit.test(character);
    if (isDigit && afterSign) return true;
    if (isGroupSign(character, signs.group) || character === signs.decimal) afterSign = true;
    else if (!isDigit && !space.test(character)) return false;
  }
  return false;
}

/** The digit groups of a number's whole part, from its first digit to the first other sign. */
function readGroups(whole: string, group: string): string[] {
  const groups: string[] = [];
  // A sign seen since the last digit: a space only groups when a digit follows it.
  let pending: 'space' | 'sign' | null = 'sign';
  for (const character of whole) {
    if (asciiDigit.test(character)) {
      if (pending) groups.push('');
      pending = null;
      groups[groups.length - 1] += character;
    } else if (groups.length === 0) continue;
    else if (isGroupSign(character, group)) pending ??= space.test(character) ? 'space' : 'sign';
    else if (!space.test(character)) break;
  }
  if (pending === 'sign' && groups.length > 0) groups.push('');
  return groups;
}

/**
 * The text from its first digit to its last: the number without the signs a format writes around
 * it, whose dots (`B/.` for the balboa, `රු.` for the rupee, `Cg.`) are not decimal signs.
 */
function digitSpan(text: string): string {
  return /\d(?:.*\d)?/su.exec(text)?.[0] ?? '';
}

/**
 * Whether the grouping sign stands right before the first digit (`,5` in English, `.5` in German):
 * half to a reader of the other convention, five to no one. A space never counts, as it also
 * parts a symbol from the number.
 */
function startsWithGroupSign(text: string, group: string): boolean {
  if (space.test(group)) return false;
  const firstDigit = text.search(asciiDigit);
  if (firstDigit < 0) return false;
  const before = text.slice(0, firstDigit).replaceAll(/\s/gu, '');
  return before.length > 0 && isGroupSign(before.at(-1) ?? '', group);
}

/**
 * Whether a typed number groups its digits in a way no locale writes, such as `1.5` or `12.50` in
 * German, where the dot groups thousands: the last group before the decimal sign must hold three
 * digits, the groups before it two or three (`12,34,567` in Indian English), and the first one to
 * three; no grouping or second decimal sign may follow the decimal sign (`1,234.5` in
 * German); and no grouping sign may stand before the first digit (`,5` in English). Text without the locale's grouping sign, or that is no number, is left to the reader.
 * `options` is the format the text is in, whose signs may be its own (`readLocaleSigns`).
 */
export function hasMalformedGrouping(
  text: string,
  locale: string,
  options?: Intl.NumberFormatOptions,
): boolean {
  const signs = readLocaleSigns(locale, undefined, options);
  const { decimal } = signs;
  const ascii = toAsciiNumberText(text, signs);
  if (startsWithGroupSign(ascii, signs.group)) return true;
  const number = digitSpan(ascii);
  const decimalAt = number.indexOf(decimal);
  if (decimalAt >= 0 && hasSignInFraction(number.slice(decimalAt + decimal.length), signs)) {
    return true;
  }
  const whole = decimalAt >= 0 ? number.slice(0, decimalAt) : number;
  const groups = readGroups(whole.trim(), signs.group);
  if (groups.length < 2) return false;
  const [first = '', ...rest] = groups;
  const last = rest.pop() ?? '';
  return (
    first.length < 1 ||
    first.length > 3 ||
    last.length !== 3 ||
    rest.some((middle) => middle.length < 2 || middle.length > 3)
  );
}
