// Decimal digits of every script read as the ASCII digits a code or a mask stores.

const decimalDigit = /^\p{Nd}$/u;

/** The value of each non-ASCII decimal digit met so far, by its character. */
const digitValues = new Map<string, string>();

/**
 * The value of a decimal digit: Unicode places each script's digits as runs of ten, zero to nine,
 * and runs that touch (as the mathematical digits do) start at a zero too, so the digits before it
 * in its run, counted modulo ten, are its value.
 */
function readDigitValue(character: string): string {
  let codePoint = character.codePointAt(0) ?? 0;
  let before = 0;
  while (decimalDigit.test(String.fromCodePoint(codePoint - 1))) {
    codePoint--;
    before++;
  }
  return String(before % 10);
}

/** One character with a decimal digit of any script (`٤`, `４`, `४`) written as its ASCII digit. */
export function toAsciiDigit(character: string): string {
  if (character.length === 1 && character >= '0' && character <= '9') return character;
  if (!decimalDigit.test(character)) return character;
  let value = digitValues.get(character);
  if (value === undefined) {
    value = readDigitValue(character);
    digitValues.set(character, value);
  }
  return value;
}

/** A text with every decimal digit of any script written as its ASCII digit; the rest stays. */
export function toAsciiDigits(text: string): string {
  let result = '';
  for (const character of text) result += toAsciiDigit(character);
  return result;
}
