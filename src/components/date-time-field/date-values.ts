// A date-time field's value model: ISO 8601 texts by mode, the field's bounds, unavailable dates and
// the localized text it shows for a value.

import { getDefaultText } from '../../core/strings.js';
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import {
  formatIsoDate,
  fromDate,
  getLocalTimeZone,
  parseIsoDate,
  parseIsoDateTime,
  parseIsoTime,
  toCalendarDate,
  toCalendarDateTime,
} from '../../primitives/index.js';
import { type BoundIssue, findOrderedBoundIssue } from '../../utils/date-bounds.js';
import { getDateFormatter } from '../../utils/intl-format.js';

/**
 * `date` (`YYYY-MM-DD`), `time` (`HH:mm`), `date-time` (`YYYY-MM-DDTHH:mm`, or zoned with
 * `timeZone`), or a `{ start, end }` range of dates (`date-range`) or of dates and times
 * (`date-time-range`).
 */
export type DateTimeFieldMode = 'date' | 'time' | 'date-time' | 'date-range' | 'date-time-range';

/** The smallest part of a time the segments edit. */
export type DateTimeFieldGranularity = 'hour' | 'minute' | 'second';

/** A complete range of ISO 8601 dates, or of dates and times in `date-time-range` mode. */
export interface DateRangeValue {
  start: string;
  end: string;
}

/**
 * Which days of a range must be available: every day from its start to its end (`contiguous`), or
 * only its start and end (`endpoints`), so a range may span unavailable days such as a holiday.
 */
export type DateTimeFieldRangeAvailability = 'contiguous' | 'endpoints';

/** A date-time field's value with its mode erased. */
export type DateFieldValue = string | DateRangeValue | null;

/** A single value's mode. */
type SingleDateMode = 'date' | 'time' | 'date-time';

/** The settings that decide how a value's text reads and is written. */
export interface DateValueOptions {
  /** Edits dates and times in this IANA time zone, as zoned values, instead of floating ones. */
  timeZone?: string | undefined;
  /**
   * The zone the field reads the clock and texts in; without `timeZone`, the zone a floating value's
   * wall clock is in: an offset or zoned text reads as wall time there.
   */
  localZone?: string | undefined;
  granularity?: DateTimeFieldGranularity | undefined;
}

export interface DateBounds {
  minValue?: string | undefined;
  maxValue?: string | undefined;
}

/** The mode of each end of a range, or of a single value. */
export function toSingleMode(mode: DateTimeFieldMode): SingleDateMode {
  if (mode === 'date-range') return 'date';
  return mode === 'date-time-range' ? 'date-time' : mode;
}

/** A date-time text as epoch milliseconds, a floating one read in UTC; `undefined` when unreadable. */
export function readDateTimeInstant(
  text: string | undefined,
  options: DateValueOptions,
): number | undefined {
  const value = parseIsoDateTime(text, options.timeZone, options.localZone);
  if (!value) return undefined;
  return ('timeZone' in value ? value.toDate() : value.toDate('UTC')).getTime();
}

/** A text as a moment on one scale per mode (milliseconds), or `null` when the mode cannot read it. */
function toMoment(text: string, mode: SingleDateMode, options: DateValueOptions): number | null {
  if (mode === 'time') {
    const time = parseIsoTime(text);
    return time
      ? ((time.hour * 60 + time.minute) * 60 + time.second) * 1000 + time.millisecond
      : null;
  }
  if (mode === 'date') return parseIsoDate(text)?.toDate('UTC').getTime() ?? null;
  return readDateTimeInstant(text, options) ?? null;
}

/**
 * Whether the mode can read a value: a single text for a single mode, and a `{ start, end }` range
 * whose ends it can both read for a range mode. `null` (no value) is readable.
 */
export function isReadableValue(
  value: DateFieldValue,
  mode: DateTimeFieldMode,
  options: DateValueOptions = {},
): boolean {
  if (value === null) return true;
  const single = toSingleMode(mode);
  const isRange = single !== mode;
  if (typeof value === 'string') return !isRange && toMoment(value, single, options) !== null;
  return (
    isRange &&
    toMoment(value.start, single, options) !== null &&
    toMoment(value.end, single, options) !== null
  );
}

/** The clock a field reads at an event: the moment, and the zone its wall clock is read in. */
interface DateClock {
  now: Date;
  /** The zone of a floating value's wall clock; a zoned field reads its own `timeZone`. */
  zone: string;
}

/**
 * The current date, or the current date and time to the granularity, as a value's text: zoned in
 * the field's `timeZone`, else the wall clock of `clock.zone` as a floating value.
 */
export function currentDateValue(
  mode: 'date' | 'date-time',
  options: DateValueOptions & DateClock,
): string {
  const moment = fromDate(options.now, options.timeZone ?? options.zone);
  if (mode === 'date') return toCalendarDate(moment).toString();
  return formatIsoDate(options.timeZone ? moment : toCalendarDateTime(moment), options.granularity);
}

/**
 * A single value's text as the field writes it: zoned in `timeZone`, without parts finer than the
 * granularity. A text the mode cannot read is kept as it is, for the field's check to refuse.
 */
function normalizeText(text: string, mode: SingleDateMode, options: DateValueOptions): string {
  const value =
    mode === 'date'
      ? parseIsoDate(text)
      : mode === 'time'
        ? parseIsoTime(text)
        : parseIsoDateTime(text, options.timeZone, options.localZone);
  return value ? formatIsoDate(value, options.granularity) : text;
}

/**
 * A value as the field writes it, each end of a range included, so a preset commits what a pick in
 * the editor would: `2026-04-20T03:42:33Z` in a Tokyo field at the hour granularity becomes
 * `2026-04-20T12:00:00+09:00[Asia/Tokyo]`.
 */
export function normalizeDateValue(
  value: DateFieldValue,
  mode: DateTimeFieldMode,
  options: DateValueOptions,
): DateFieldValue {
  if (!value || mode === 'date' || mode === 'date-range') return value;
  const single = toSingleMode(mode);
  if (typeof value === 'string') return normalizeText(value, single, options);
  return {
    start: normalizeText(value.start, single, options),
    end: normalizeText(value.end, single, options),
  };
}

/** Which bound a value breaks, with that bound's value; a range's end may not precede its start. */
export function findBoundIssue(
  value: DateFieldValue,
  mode: DateTimeFieldMode,
  { minValue, maxValue, ...options }: DateBounds & DateValueOptions,
): BoundIssue | null {
  if (!value) return null;
  const single = toSingleMode(mode);
  // Texts the mode cannot read compare as equal, so they break no bound.
  const compare = (left: string, right: string) => {
    const before = toMoment(left, single, options);
    const after = toMoment(right, single, options);
    return before === null || after === null ? 0 : before - after;
  };
  return findOrderedBoundIssue(value, compare, { minValue, maxValue });
}

/** The `YYYY-MM-DD` date a date or date-and-time text falls on, or `null`. */
function toCalendarDay(
  text: string,
  mode: 'date' | 'date-time',
  options: DateValueOptions = {},
): string | null {
  if (mode === 'date') return parseIsoDate(text)?.toString() ?? null;
  const value = parseIsoDateTime(text, options.timeZone, options.localZone);
  return value ? toCalendarDate(value).toString() : null;
}

/**
 * Whether a value, or any calendar day of its inclusive range, falls on a date `isDateUnavailable`
 * refuses; with `rangeAvailability: 'endpoints'`, only a range's start and end days count.
 */
export function isUnavailableValue(
  value: DateFieldValue,
  mode: DateTimeFieldMode,
  options: DateValueOptions & {
    isDateUnavailable?: ((date: string) => boolean) | undefined;
    rangeAvailability?: DateTimeFieldRangeAvailability | undefined;
  },
): boolean {
  const { isDateUnavailable } = options;
  const single = toSingleMode(mode);
  if (!value || !isDateUnavailable || single === 'time') return false;
  const ends = typeof value === 'string' ? [value] : [value.start, value.end];
  const days = ends.map((end) => toCalendarDay(end, single, options));
  if (days.some((day) => day !== null && isDateUnavailable(day))) return true;
  if (options.rangeAvailability === 'endpoints') return false;
  const start = parseIsoDate(days[0]);
  const end = parseIsoDate(days[1]);
  if (!start || !end) return false;
  for (let day = start.add({ days: 1 }); day.compare(end) < 0; day = day.add({ days: 1 })) {
    if (isDateUnavailable(day.toString())) return true;
  }
  return false;
}

/**
 * The instant `formatDateValue` writes a value as. A floating date or date and time is placed in
 * UTC and written in UTC, so a wall time the local zone skips (a daylight saving gap) keeps its
 * digits; a zoned one is its own instant, written in its zone.
 */
function toDate(text: string, mode: SingleDateMode, options: DateValueOptions): Date | null {
  const localZone = options.localZone ?? getLocalTimeZone();
  if (mode === 'date') return parseIsoDate(text)?.toDate('UTC') ?? null;
  if (mode === 'date-time') {
    const value = parseIsoDateTime(text, options.timeZone, localZone);
    if (!value) return null;
    return 'timeZone' in value ? value.toDate() : value.toDate('UTC');
  }
  const time = parseIsoTime(text);
  return time ? new Date(2000, 0, 1, time.hour, time.minute, time.second) : null;
}

/** How `formatDateValue` writes a value: the editor's locale, precision and hour cycle. */
interface FormatDateOptions extends DateValueOptions {
  locale: string;
  /** Writes times on a 12- or 24-hour clock instead of the locale's. */
  hourCycle?: 12 | 24 | undefined;
  /**
   * Joins the ends of a range no localized range format reads, such as unreadable text. Defaults
   * to the default language's `valueRange` message.
   */
  joinRange?: ((start: string, end: string) => string) | undefined;
}

function formatOptions(
  mode: SingleDateMode,
  options: FormatDateOptions,
): Intl.DateTimeFormatOptions {
  if (mode === 'date') return { dateStyle: 'medium', timeZone: 'UTC' };
  const timeStyle = options.granularity === 'second' ? 'medium' : 'short';
  const clock = options.hourCycle === undefined ? {} : { hour12: options.hourCycle === 12 };
  if (mode === 'time') return { timeStyle, ...clock };
  // Without a zone the value is floating: `toDate` placed it in UTC.
  const timeZone = options.timeZone ?? 'UTC';
  return { dateStyle: 'medium', timeStyle, timeZone, ...clock };
}

/**
 * A value as localized text: a date, a time, both, or a range, at the editor's granularity and
 * hour cycle. Unreadable text is kept.
 */
export function formatDateValue(
  value: Exclude<DateFieldValue, null>,
  mode: DateTimeFieldMode,
  options: FormatDateOptions,
): string {
  const single = toSingleMode(mode);
  const formatter = getDateFormatter(options.locale, formatOptions(single, options));
  if (typeof value !== 'string') {
    const start = toDate(value.start, single, options);
    const end = toDate(value.end, single, options);
    if (!start || !end) {
      return (
        options.joinRange ?? getDefaultText(commonStrings, contentStrings, fieldStrings).valueRange
      )(value.start, value.end);
    }
    if (end < start) {
      return (
        options.joinRange ?? getDefaultText(commonStrings, contentStrings, fieldStrings).valueRange
      )(formatter.format(start), formatter.format(end));
    }
    return formatter.formatRange(start, end);
  }
  const date = toDate(value, single, options);
  return date ? formatter.format(date) : value;
}

/** Name the first or last whole step that passes the same bound used by validation. */
export function formatDateBound(
  { limit, bound }: BoundIssue,
  mode: DateTimeFieldMode,
  options: FormatDateOptions,
): string {
  const single = toSingleMode(mode);
  if (single === 'date') return formatDateValue(limit, mode, options);
  const value =
    single === 'time'
      ? parseIsoTime(limit)
      : parseIsoDateTime(limit, options.timeZone, options.localZone);
  if (!value) return limit;
  const step = { hour: 3600, minute: 60, second: 1 }[options.granularity ?? 'minute'] * 1000;
  const time = ((value.hour * 60 + value.minute) * 60 + value.second) * 1000 + value.millisecond;
  const round = bound === 'min' ? Math.ceil : Math.floor;
  const target = round(time / step) * step;
  // A time-only minimum after the day's last step cannot wrap around to midnight.
  if (single === 'time' && target >= 86_400_000) return limit;
  const written = formatIsoDate(value.add({ milliseconds: target - time }), options.granularity);
  return formatDateValue(written, mode, options);
}
