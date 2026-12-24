// Reads the library's ISO 8601 date and time texts as the date objects the date building blocks
// edit, and writes those objects back as texts (specs/PRIMITIVES.md, UIC-PRIMITIVES-1.2). A
// replacement library provides the same functions for its own date objects. The module is
// server-safe, so it also re-exports the date functions that server-safe utilities call.

import {
  type CalendarDate,
  type CalendarDateTime,
  fromAbsolute,
  fromDate,
  getLocalTimeZone,
  GregorianCalendar,
  parseDate,
  parseDateTime,
  parseTime,
  parseZonedDateTime,
  type Time,
  toCalendar,
  toCalendarDate,
  toCalendarDateTime,
  toTimeZone,
  toZoned,
  type ZonedDateTime,
} from '@internationalized/date';

export type { CalendarDate, DateValue } from '@internationalized/date';
export {
  createCalendar,
  DateFormatter,
  fromDate,
  getLocalTimeZone,
  resetLocalTimeZone,
  setLocalTimeZone,
  startOfWeek,
  Time,
  toCalendar,
  toCalendarDate,
  toCalendarDateTime,
  toZoned,
} from '@internationalized/date';

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
// No `[` inside, so each `[` is read only to the next one: a text of many `[` stays linear.
const zonePattern = /\[[^[\]]+\]$/;
const offsetPattern = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i;

function attempt<T>(parse: () => T): T | null {
  try {
    return parse();
  } catch {
    return null;
  }
}

const pad = (part: number) => String(part).padStart(2, '0');

/** A date-time with seconds optional, a fraction optional, and `Z` or a `±hh`, `±hhmm` or `±hh:mm` offset. */
const absolutePattern =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:Z|([+-])(\d{2})(?::?(\d{2}))?)$/i;

/** The offset of `±hh:mm` in milliseconds (0 for `Z`), or `undefined` when out of range. */
function readOffset(sign: string | undefined, hours = '0', minutes = '0'): number | undefined {
  const [h, m] = [Number(hours), Number(minutes)];
  if (h > 23 || m > 59) return undefined;
  // The sign applies to the whole offset: -03:30 is three and a half hours behind.
  return (sign === '-' ? -1 : 1) * (h * 60 + m) * 60_000;
}

/** Epoch milliseconds of a UTC date and time, or `undefined` when a field rolled over (02-30, 24:00). */
function readUtcFields(fields: readonly number[], millisecond: number): number | undefined {
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = fields;
  const date = new Date(0);
  // setUTCFullYear keeps years below 100 as written, where Date.UTC reads them as 19xx.
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, millisecond);
  const read = [
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
  ];
  return read.every((value, index) => value === fields[index]) ? date.getTime() : undefined;
}

/**
 * Epoch milliseconds of a date-time that names its instant (`Z` or an offset), read with plain
 * arithmetic: no time zone is involved. `undefined` for any other text and for a field out of
 * range. This is the one reader of offsets: `parseIsoDateTime` builds its zoned values from it.
 */
export function readAbsoluteInstant(text: string): number | undefined {
  const match = absolutePattern.exec(text);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second = '0', fraction = '', sign, ...offset] = match;
  const offsetMs = readOffset(sign, ...offset);
  if (offsetMs === undefined || year === '0000') return undefined;
  const fields = [year, month, day, hour, minute, second].map(Number);
  const local = readUtcFields(fields, Number(fraction.padEnd(3, '0').slice(0, 3)));
  return local === undefined ? undefined : local - offsetMs;
}

/** The calendar day an instant falls on in a time zone. */
export function toZoneDate(at: Date | number, timeZone: string): CalendarDate {
  return toCalendarDate(fromDate(new Date(at), timeZone));
}

/** A `YYYY-MM-DD` text as a calendar date, or `null` when it is not a real date. */
export function parseIsoDate(text: string | null | undefined): CalendarDate | null {
  // CalendarDate constrains year zero to 0001, which would silently change the supplied day.
  if (!text || !isoDatePattern.test(text) || text.startsWith('0000')) return null;
  return attempt(() => parseDate(text));
}

/** An `HH:mm` or `HH:mm:ss` text (fractions of a second ignored) as a time of day, or `null`. */
export function parseIsoTime(text: string | null | undefined): Time | null {
  return text ? attempt(() => parseTime(text)) : null;
}

/**
 * A date and time text as the wall time it edits as. Without `timeZone` the result is a floating
 * date and time: a floating text reads as written, and a text with an offset or a zone reads as the
 * wall time of its instant in `localZone` (the local time zone by default). With `timeZone` the
 * result is zoned there: a zoned or offset text converts to the zone, and a floating text reads as
 * wall time in it. `null` when the text is not a date and time.
 */
export function parseIsoDateTime(
  text: string | null | undefined,
  timeZone?: string,
  localZone?: string,
): CalendarDateTime | ZonedDateTime | null {
  if (!text || isoDatePattern.test(text)) return null;
  const zone = timeZone ?? localZone ?? getLocalTimeZone();
  const zoned = attempt(() => {
    if (zonePattern.test(text)) return toTimeZone(parseZonedDateTime(text), zone);
    if (!offsetPattern.test(text)) return null;
    const instant = readAbsoluteInstant(text);
    return instant === undefined ? null : fromAbsolute(instant, zone);
  });
  if (zoned) return timeZone ? zoned : toCalendarDateTime(zoned);
  const floating = attempt(() => parseDateTime(text));
  if (!floating) return null;
  return timeZone ? attempt(() => toZoned(floating, timeZone)) : floating;
}

/**
 * A zoned date and time with its finer parts reset, in the same occurrence of a repeated hour: at
 * the end of daylight saving time, 01:30 in the second 01:00 hour truncates to 01:00 of that second
 * hour, not the first. A wall time the zone skips resolves forward, as `set` does by default.
 */
function truncateZoned(
  value: ZonedDateTime,
  parts: { minute: number; second: number; millisecond: number },
): ZonedDateTime {
  const occurrences = [value.set(parts, 'earlier'), value.set(parts, 'later')];
  return occurrences.find((candidate) => candidate.offset === value.offset) ?? value.set(parts);
}

/**
 * Whether a date object's day falls in the years `formatIsoDate` writes as `YYYY`: 0001 to 9999 of
 * the Gregorian calendar. A year typed in part in a calendar that counts from before 1 AD (Buddhist
 * year 2 is 542 BC) does not, and would be written as an expanded year (`-000541`).
 */
export function hasIsoYear(value: CalendarDate | CalendarDateTime | ZonedDateTime): boolean {
  const day = toCalendar(toCalendarDate(value), new GregorianCalendar());
  return day.era === 'AD' && day.year <= 9999;
}

/**
 * A date object as its ISO 8601 text: `YYYY-MM-DD` for a date, `HH:mm` (`HH:mm:ss` at the `second`
 * granularity) for a time, `YYYY-MM-DDTHH:mm` (or with seconds) for a floating date and time, and
 * `YYYY-MM-DDTHH:mm:ss±HH:MM[Zone]` for a zoned one. Finer parts than the granularity are dropped.
 */
export function formatIsoDate(
  value: CalendarDate | CalendarDateTime | ZonedDateTime | Time,
  granularity: 'hour' | 'minute' | 'second' = 'minute',
): string {
  if (!('hour' in value)) return value.toString();
  const minute = granularity === 'hour' ? 0 : value.minute;
  const second = granularity === 'second' ? value.second : 0;
  const time = `${pad(value.hour)}:${pad(minute)}`;
  const clock = granularity === 'second' ? `${time}:${pad(second)}` : time;
  if (!('day' in value)) return clock;
  if ('timeZone' in value)
    return truncateZoned(value, { minute, second, millisecond: 0 }).toString();
  return `${toCalendarDate(value).toString()}T${clock}`;
}
