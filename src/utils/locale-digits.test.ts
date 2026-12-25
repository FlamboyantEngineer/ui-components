import { describe, expect, it } from 'vitest';
import { toNamedDigits } from './locale-digits.js';

describe('toNamedDigits', () => {
  it.each([
    ['ar-SA-u-nu-latn', '٢٥', '25'],
    ['fa-IR-u-ca-persian-nu-latn', '۱۴۰۵/2', '1405/2'],
    ['hi-IN-u-nu-deva', '2५.5', '२५.५'],
    ['ar-SA', '25٢', '25٢'],
    ['en-US', '٢5', '٢5'],
  ])(
    'UIC-NUMBER-FIELD-1.2 writes digits typed in %s as it names them',
    (locale, text, expected) => {
      expect(toNamedDigits(text, locale)).toBe(expected);
    },
  );
});
