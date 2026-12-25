// Typed percents as React Aria's parser reads them.

import { getNumberFormat } from '../../utils/intl-format.js';
import { readLocaleSigns, toAsciiMinus } from './locale-signs.js';

/** The decimal signs of a locale, in its own digits and in Latin ones, and its own zero. */
interface DecimalSigns {
  own: string;
  latin: string;
  zero: string;
}

function readDecimalSigns(locale: string): DecimalSigns {
  const options = { style: 'percent' } as const;
  const { decimal, digits } = readLocaleSigns(locale, undefined, options);
  const latin = readLocaleSigns(locale, 'latn', options).decimal;
  return { own: decimal, latin, zero: digits[0] ?? '0' };
}

const exponentText = /^\s*([+-]?)(\d*)(\D?)(\d*)e([+-]?\d{1,3})\s*%?\s*$/i;

/** The digits of a number written with an exponent, without it, or `null` for any other text. */
function expandExponent(text: string, sign: string): string | null {
  const match = exponentText.exec(toAsciiMinus(text));
  if (!match) return null;
  const [, minus = '', whole = '', dot = '', fraction = '', exponent = ''] = match;
  if (whole + fraction === '' || (dot !== '' && dot !== sign)) return null;
  const value = Number(`${whole || '0'}.${fraction || '0'}e${exponent}`);
  if (!Number.isFinite(value)) return null;
  const digits = getNumberFormat('en-US', {
    useGrouping: false,
    maximumFractionDigits: 20,
  }).format(value);
  return minus + digits.replace('.', sign);
}

/**
 * A percent as React Aria's parser reads it. The parser divides percents by moving the decimal sign
 * in the text, which loses the digits of a text that starts with the sign (`.5`) and miscounts those
 * of an exponent (`1e3`): the text gets its leading zero, and the exponent is written out.
 */
export function toPercentText(text: string, locale: string): string {
  const { own, latin, zero } = readDecimalSigns(locale);
  const expanded = expandExponent(text, latin);
  if (expanded !== null) return expanded;
  const first = text.search(/\p{Nd}/u);
  const sign = text[first - 1];
  if (first < 1 || (sign !== own && sign !== latin)) return text;
  const leading = /[0-9]/.test(text[first] ?? '') ? '0' : zero;
  return text.slice(0, first - 1) + leading + text.slice(first - 1);
}
