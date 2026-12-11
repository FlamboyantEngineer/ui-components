import { fromDate, toCalendarDate } from '../primitives/index.js';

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
