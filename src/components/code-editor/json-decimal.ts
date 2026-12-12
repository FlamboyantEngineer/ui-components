/** A nonzero number has its point after `places` digits and no leading or trailing zeroes. */
export interface JsonDecimal {
  sign: number;
  digits: string;
  places: number;
}

/**
 * The token is already valid JSON. Keep the significant digits verbatim. An exponent too large
 * for exact arithmetic is already beyond any token length or finite JavaScript schema bound,
 * so its direction alone decides magnitude and integrality. Never expand the exponent.
 */
export function readDecimal(text: string): JsonDecimal {
  const [mantissa = '', exponent = '0'] = text.split(/[eE]/);
  const negative = mantissa.startsWith('-');
  const [whole = '', fraction = ''] = mantissa.slice(negative ? 1 : 0).split('.');
  const digits = whole + fraction;
  const first = digits.search(/[1-9]/);
  if (first === -1) return { sign: 0, digits: '', places: 0 };
  let end = digits.length;
  while (digits[end - 1] === '0') end -= 1;
  return {
    sign: negative ? -1 : 1,
    digits: digits.slice(first, end),
    places: whole.length - first + Number(exponent),
  };
}

/** Compare to the decimal spelling of a numeric schema value. */
export function compareDecimal(value: JsonDecimal, bound: number): number {
  if (!Number.isFinite(bound)) return -bound;
  const other = readDecimal(String(bound));
  if (value.sign !== other.sign) return value.sign - other.sign;
  if (value.places !== other.places) return value.sign * (value.places - other.places);
  if (value.digits === other.digits) return 0;
  return value.sign * (value.digits < other.digits ? -1 : 1);
}
