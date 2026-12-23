import { fromDate, parseIsoDate, parseIsoDateTime, toCalendarDate } from '../primitives/index.js';
import { isDate } from './is-date.js';

/**
 * A date's day in local time as a four-digit `YYYY-MM-DD`, which compares as text in day order; an
 * invalid date and a year outside 1 to 9999 have no day.
 */
export function toLocalDay(date: Date): string | null {
  const year = date.getFullYear();
  if (Number.isNaN(year) || year < 1 || year > 9999) return null;
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${month}-${day}`;
}

/**
 * A date's day in `timeZone` as a four-digit `YYYY-MM-DD`, or in local time without one; an invalid
 * date and a year outside 1 to 9999 have no day.
 */
export function toZonedDay(date: Date, timeZone: string | undefined): string | null {
  if (!timeZone) return toLocalDay(date);
  if (Number.isNaN(date.getTime())) return null;
  return toDayText(toCalendarDate(fromDate(new Date(date.getTime()), timeZone)));
}

/** A calendar date as `YYYY-MM-DD` in years 1 to 9999 (AD), else no day. */
export function toDayText(date: {
  era: string;
  year: number;
  toString: () => string;
}): string | null {
  return date.era === 'AD' && date.year <= 9999 ? date.toString() : null;
}

/**
 * A value's day as `YYYY-MM-DD`, in years 1 to 9999: a date's day in `timeZone`; a text's written
 * day, spaces around it aside, unless it is a date and time with an offset or a zone, whose instant
 * falls on its day in `timeZone` as a date's does. Invalid dates, years outside that range and
 * other values have no day.
 */
export function readDay(
  value: string | number | boolean | Date | null | undefined,
  timeZone: string | undefined,
): string | null {
  if (isDate(value)) return toZonedDay(value, timeZone);
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const day = text.slice(0, 10);
  if (!parseIsoDate(day)) return null;
  if (text.length === 10) return day;
  const instant = parseIsoDateTime(text, undefined, timeZone);
  return instant ? toDayText(toCalendarDate(instant)) : day;
}
