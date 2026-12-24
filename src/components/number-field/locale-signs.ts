// The signs a locale writes plain numbers with, which every reader of typed numbers starts from.

import { getNumberFormat } from '../../utils/intl-format.js';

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
