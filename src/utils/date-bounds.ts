// The bound reader and check every date field shares.

import { parseIsoDate, parseIsoDateTime } from '../primitives/index.js';
import { warnInDevelopment } from './warn-in-development.js';

/** A bound a value breaks, with the limit to name in the message. */
export interface BoundIssue {
  bound: 'min' | 'max';
  limit: string;
}

/**
 * The bound contract every date field shares: a value, or either end of a range, may not precede
 * `minValue` or follow `maxValue`, and a range's end may not precede its start, which reads as
 * breaking a minimum of the start. `compare` orders two texts, or answers `0` for a text it cannot
 * read.
 */
export function findOrderedBoundIssue(
  value: string | { start: string; end: string },
  compare: (left: string, right: string) => number,
  { minValue, maxValue }: { minValue?: string | undefined; maxValue?: string | undefined },
): BoundIssue | null {
  const ends = typeof value === 'string' ? [value] : [value.start, value.end];
  if (minValue && ends.some((end) => compare(end, minValue) < 0)) {
    return { bound: 'min', limit: minValue };
  }
  if (maxValue && ends.some((end) => compare(end, maxValue) > 0)) {
    return { bound: 'max', limit: maxValue };
  }
  if (typeof value === 'string' || compare(value.end, value.start) >= 0) return null;
  return { bound: 'min', limit: value.start };
}

/** How a field compares its bounds: as days, dates and times, months or years. */
type DateBoundReading = 'day' | 'date-time' | 'month' | 'year';

/** Which bound a text is, and the field and prop that name it in a warning. */
interface DateBoundSource {
  end: 'min' | 'max';
  field: string;
}

const dayPattern = /^(\d{4}-\d{2}-\d{2})(?:T|$)/;
const monthPattern = /^(\d{4}-\d{2})(?:-|$)/;
const yearPattern = /^(\d{4})(?:-|$)/;

/** The `YYYY-MM-DD` day a date, or a date and time, is written on, or `null`. */
function readWrittenDay(text: string): string | null {
  const day = dayPattern.exec(text)?.[1];
  return day && parseIsoDate(day) ? day : null;
}

function readByMeaning(text: string, reading: DateBoundReading, end: 'min' | 'max') {
  if (reading === 'year') return yearPattern.exec(text)?.[1] ?? null;
  if (reading === 'month') return monthPattern.exec(text)?.[1] ?? null;
  if (reading === 'day') return readWrittenDay(text);
  if (parseIsoDateTime(text, 'UTC')) return text;
  const day = parseIsoDate(text)?.toString();
  if (!day) return null;
  return end === 'min' ? `${day}T00:00` : `${day}T23:59:59.999`;
}

/**
 * A bound read by its meaning rather than its shape, as the text the field compares: a day for a
 * date and time is the start of that day as a minimum and its end as a maximum (wall time, so in
 * the field's zone); a date and time for a day, a month or a year is the period it is written in,
 * and a full date for a month or a year likewise. A bound that is none of these is left out, with
 * a development warning naming it.
 */
function readDateBound(
  text: string | undefined,
  reading: DateBoundReading,
  { end, field }: DateBoundSource,
): string | undefined {
  if (!text) return undefined;
  const read = readByMeaning(text, reading, end);
  if (read !== null) return read;
  const prop = end === 'min' ? 'minValue' : 'maxValue';
  warnInDevelopment(`${field} ignores ${prop} "${text}": it is no date or date and time.`);
  return undefined;
}

/** A field's lower and upper date bounds, as texts. */
interface DateBoundTexts {
  minValue?: string | undefined;
  maxValue?: string | undefined;
}

/** Both bounds of a field read by their meaning (see `readDateBound`). */
export function readDateBounds(
  bounds: DateBoundTexts,
  reading: DateBoundReading,
  field: string,
): DateBoundTexts {
  return {
    minValue: readDateBound(bounds.minValue, reading, { end: 'min', field }),
    maxValue: readDateBound(bounds.maxValue, reading, { end: 'max', field }),
  };
}
