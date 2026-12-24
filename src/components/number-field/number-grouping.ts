// Whether typed digit grouping is one a person could have meant as grouping.

import { type LocaleSigns, readLocaleSigns } from './locale-signs.js';

// Spaces, as space-grouping locales group with a no-break or narrow no-break space that people type
// as an ordinary one.
const space = /\s/u;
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
    const isDigit = signs.digits.includes(character) || /\p{Nd}/u.test(character);
    if (isDigit && afterSign) return true;
    if (isGroupSign(character, signs.group) || character === signs.decimal) afterSign = true;
    else if (!isDigit && !space.test(character)) return false;
  }
  return false;
}

/** The digit groups of a number's whole part, from its first digit to the first other sign. */
function readGroups(whole: string, { group, digits }: LocaleSigns): string[] {
  const groups: string[] = [];
  // A sign seen since the last digit: a space only groups when a digit follows it.
  let pending: 'space' | 'sign' | null = 'sign';
  for (const character of whole) {
    if (digits.includes(character) || /\p{Nd}/u.test(character)) {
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
function digitSpan(text: string, { digits }: LocaleSigns): string {
  const characters = Array.from(text);
  const isDigit = (character: string) => digits.includes(character) || /\p{Nd}/u.test(character);
  const first = characters.findIndex(isDigit);
  if (first < 0) return '';
  return characters.slice(first, characters.findLastIndex(isDigit) + 1).join('');
}

/**
 * Whether a typed number groups its digits in a way no locale writes, such as `1.5` or `12.50` in
 * German, where the dot groups thousands: the last group before the decimal sign must hold three
 * digits, the groups before it two or three (`12,34,567` in Indian English), and the first one to
 * three; and no grouping or second decimal sign may follow the decimal sign (`1,234.5` in
 * German). Text without the locale's grouping sign, or that is no number, is left to the reader.
 */
export function hasMalformedGrouping(text: string, locale: string): boolean {
  const signs = readLocaleSigns(locale);
  const { decimal } = signs;
  const number = digitSpan(text, signs);
  const decimalAt = number.indexOf(decimal);
  if (decimalAt >= 0 && hasSignInFraction(number.slice(decimalAt + decimal.length), signs)) {
    return true;
  }
  const whole = decimalAt >= 0 ? number.slice(0, decimalAt) : number;
  const groups = readGroups(whole.trim(), signs);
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
