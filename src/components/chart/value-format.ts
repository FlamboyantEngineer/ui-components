// How a chart writes a value a host gave no format for: with the digits that tell it apart
// (specs/CHART.md).

import { limitsDigits } from '../../utils/digit-options.js';
import { getNumberFormat } from '../../utils/intl-format.js';
import { summarizeNumbers } from '../../utils/summarize-numbers.js';

/** Writes values as text; an `Intl.NumberFormat` is one. */
export interface ValueFormat {
  format: (value: number) => string;
}

/** The most significant digits a value is written with: past these a sum shows rounding noise. */
const maxSignificantDigits = 15;
/** The most fraction digits `Intl.NumberFormat` writes. */
const mostFractionDigits = 100;
/** The significant digits of a readout, such as a difference of two readings. */
const readingDigits = 12;

/** A format that writes a value rounded to nothing as zero, without a minus sign. */
function withoutNegativeZero(format: ValueFormat): ValueFormat {
  const negativeZero = format.format(-0);
  return {
    format: (value) => {
      const text = format.format(value);
      return value <= 0 && text === negativeZero ? format.format(0) : text;
    },
  };
}

const orderOf = (value: number) => Math.floor(Math.log10(Math.abs(value)));

/** The fraction digits that keep `figures` figures of a number below one, or 0 for a larger one. */
function countFractionDigits(value: number, figures: number): number {
  return value !== 0 && Math.abs(value) < 1 ? figures - 1 - orderOf(value) : 0;
}

function createValueFormat(
  base: Intl.NumberFormat,
  options: Intl.NumberFormatOptions | undefined,
  span: number,
): ValueFormat {
  if (limitsDigits(options) || options?.style === 'currency') return withoutNegativeZero(base);
  const { locale, maximumFractionDigits = 3, style } = base.resolvedOptions();
  const scale = style === 'percent' ? 100 : 1;
  const shared = Math.max(maximumFractionDigits, countFractionDigits(span * scale, 3));
  return {
    format: (value) => {
      const shown = value * scale;
      const figures = maxSignificantDigits - 1 - (shown === 0 ? 0 : orderOf(shown));
      const digits = Math.max(
        maximumFractionDigits,
        Math.min(Math.max(shared, countFractionDigits(shown, 3)), figures),
      );
      if (digits > mostFractionDigits) {
        // Past the decimals a format writes, the same figures take a power of ten.
        const significant = digits + 1 + orderOf(shown);
        return getNumberFormat(locale, {
          ...options,
          notation: 'scientific',
          maximumSignificantDigits: significant,
        }).format(value);
      }
      const format =
        digits === maximumFractionDigits
          ? base
          : getNumberFormat(locale, { ...options, maximumFractionDigits: digits });
      return withoutNegativeZero(format).format(value);
    },
  };
}

const formats = new WeakMap<Intl.NumberFormat, Map<number, ValueFormat>>();

/**
 * The format of a chart's values, whose highest and lowest are `span` apart. Options that say
 * nothing about digits get as many as a small value needs to show three figures (`0.0002`, never
 * `0`), and as the values need to differ (`1.0001` beside `1.0002`); past a hundred decimals the
 * same figures take a power of ten (`1.23E-150`). The same locale, options and
 * span give the same format.
 */
export function getValueFormat(
  locale: string,
  options: Intl.NumberFormatOptions | undefined,
  span: number,
): ValueFormat {
  const base = getNumberFormat(locale, options);
  const bySpan = formats.get(base) ?? new Map<number, ValueFormat>();
  formats.set(base, bySpan);
  const digits = countFractionDigits(span, 1);
  const known = bySpan.get(digits);
  if (known) return known;
  const format = createValueFormat(base, options, digits === 0 ? 0 : 10 ** -digits);
  bySpan.set(digits, format);
  return format;
}

/** The distance between the lowest and the highest finite value, or 0 without two. */
export function findSpan(values: Iterable<unknown>): number {
  const { count, min, max } = summarizeNumbers(values);
  return count > 0 && Number.isFinite(max - min) ? max - min : 0;
}

/**
 * Writes a reading, a coordinate or a difference in full, in the locale: enough digits to tell
 * acquired samples apart and too few to show rounding noise. Very small and large numbers take a
 * power of ten.
 */
export function getReadingFormat(locale: string | undefined): (value: number) => string {
  const write = (options?: Intl.NumberFormatOptions) =>
    withoutNegativeZero(
      getNumberFormat(locale, { ...options, maximumSignificantDigits: readingDigits }),
    );
  return (value) => {
    const isPlain = value === 0 || (Math.abs(value) >= 1e-6 && Math.abs(value) < 1e15);
    return write(isPlain ? undefined : { notation: 'scientific' }).format(value);
  };
}
