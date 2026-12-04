// Whether typed digit grouping is one a person could have meant as grouping.

import { getNumberFormat } from '../../utils/intl-format.js';

// Spaces, as space-grouping locales group with a no-break or narrow no-break space that people type
// as an ordinary one.
const space = /\s/u;

/** The grouping and decimal signs a locale writes numbers with. */
function readSigns(locale: string): { group: string; decimal: string } {
  const parts = getNumberFormat(locale, {}).formatToParts(11_111.5);
  return {
    group: parts.find((part) => part.type === 'group')?.value ?? ',',
    decimal: parts.find((part) => part.type === 'decimal')?.value ?? '.',
  };
}

/**
 * Whether the whole part of a typed number groups its digits in a way no locale writes, such as
 * `1.5` or `12.50` in German, where the dot groups thousands: the last group before the decimal
 * sign must hold three digits, the groups before it two or three (`12,34,567` in Indian English),
 * and the first one to three. Text without the locale's grouping sign, or that is no number, is
 * left to the reader.
 */
export function hasMalformedGrouping(text: string, locale: string): boolean {
  const { group, decimal } = readSigns(locale);
  const isSpaceGroup = space.test(group);
  const [whole = ''] = text.split(decimal);
  const isGroup = (character: string) =>
    character === group || (isSpaceGroup && space.test(character));
  const run = /[\p{Nd}\s\p{Zs}٬'’.,]+/u.exec(whole.trim())?.[0].trim() ?? '';
  const groups: string[] = [''];
  for (const character of run) {
    if (isGroup(character)) groups.push('');
    else if (/\p{Nd}/u.test(character)) groups[groups.length - 1] += character;
  }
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
