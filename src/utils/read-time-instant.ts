import { parseIsoDate, parseIsoDateTime, toZoned } from '../primitives/index.js';

/** A date-time with seconds optional, milliseconds optional, and `Z` or a `±hh:mm` offset. */
const absolutePattern =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:Z|([+-])(\d{2}):(\d{2}))$/;

/** The offset of `±hh:mm` in milliseconds (0 for `Z`), or `undefined` when out of range. */
function readOffset(sign: string | undefined, hours = '0', minutes = '0'): number | undefined {
  const [h, m] = [Number(hours), Number(minutes)];
  if (h > 23 || m > 59) return undefined;
  return (sign === '-' ? -1 : 1) * (h * 60 + m) * 60_000;
}

/** Whether `Date.UTC` kept every field as written, so none rolled over (2026-02-30, 24:00). */
function keepsFields(date: Date, fields: readonly number[]): boolean {
  const read = [
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
  ];
  return read.every((value, index) => value === fields[index]);
}

/**
 * Epoch milliseconds of a date-time that names its instant (`Z` or an offset), read with plain
 * arithmetic: no time zone is involved. `undefined` for any other text and for a field out of range,
 * which the full reader then decides, so both read every text alike.
 */
function readAbsolute(text: string): number | undefined {
  const match = absolutePattern.exec(text);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second = '0', fraction = '', sign, ...offset] = match;
  const fields = [year, month, day, hour, minute, second].map(Number);
  const [y = 0, mo = 0, d = 0, h = 0, mi = 0, s = 0] = fields;
  const offsetMs = readOffset(sign, ...offset);
  // Years below 100 would read as 19xx; the full reader decides them.
  if (y < 100 || offsetMs === undefined) return undefined;
  const local = Date.UTC(y, mo - 1, d, h, mi, s, Number(fraction.padEnd(3, '0').slice(0, 3)));
  return keepsFields(new Date(local), fields) ? local - offsetMs : undefined;
}

/** Epoch milliseconds of an ISO date or date-time in `timeZone`, or NaN for unreadable text. */
export function readTimeInstant(text: string, timeZone: string): number {
  const absolute = readAbsolute(text);
  if (absolute !== undefined) return absolute;
  const date = parseIsoDate(text);
  if (date) return toZoned(date, timeZone).toDate().getTime();
  const dateTime = parseIsoDateTime(text, timeZone);
  return dateTime && 'timeZone' in dateTime ? dateTime.toDate().getTime() : Number.NaN;
}
