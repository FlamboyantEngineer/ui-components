// Size and count props a host passes, read before a component divides by them or draws that many.

import { warnInDevelopment } from './warn-in-development.js';

/**
 * A length in pixels a component lays out with or divides by (a row height, a column width): the
 * value while it is finite and above 0, else `fallback`. A zero or not-a-number size, as a setting
 * read from storage may be, would freeze or loop the layout; it is warned about in development.
 */
export function readSizeProp(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  if (Number.isFinite(value) && value > 0) return value;
  warnInDevelopment(
    `${name} must be a finite number above 0; ${String(value)} reads as ${String(fallback)}.`,
  );
  return fallback;
}

/**
 * A bound, or a length a component keeps within bounds, that may be 0: the value while it is
 * finite, else `fallback`, which is warned about in development.
 */
export function readFiniteProp(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined || Number.isFinite(value)) return value ?? fallback;
  warnInDevelopment(
    `${name} must be a finite number; ${String(value)} reads as ${String(fallback)}.`,
  );
  return fallback;
}

/** The whole numbers a count prop may take, and the one it takes when it is no number at all. */
interface CountRange {
  min: number;
  max: number;
  fallback: number;
}

/**
 * A count of things a component draws (cells, months, slides): the value rounded down to a whole
 * number and kept from `min` to `max`, or `fallback` when it is not a number. A count outside the
 * range, or not a whole number, is warned about in development.
 */
export function readCountProp(
  value: number | undefined,
  { min, max, fallback }: CountRange,
  name: string,
): number {
  if (value === undefined) return fallback;
  const count = Number.isNaN(value) ? fallback : Math.min(max, Math.max(min, Math.floor(value)));
  if (count !== value) {
    warnInDevelopment(
      `${name} must be a whole number from ${String(min)} to ${String(max)}; ${String(value)} reads as ${String(count)}.`,
    );
  }
  return count;
}
