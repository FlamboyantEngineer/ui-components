// The days of a calendar view as `YYYY-MM-DD` texts, which sort in calendar order: today in a time
// zone, shifts by days, weeks and months, the days of a week or a month, and keyboard moves.

import {
  type CalendarDate,
  createCalendar,
  fromDate,
  parseIsoDate,
  startOfWeek,
  toCalendar,
  toCalendarDateTime,
  toZoned,
  toZoneDate,
} from '../../primitives/index.js';
import { getDateTimeFormat, hasGregorianMonths } from '../../utils/intl-format.js';
import type { TimeScaleWeekday } from '../../utils/time-scale.js';

/** A shift of a day by whole days, weeks or months. */
interface DayShift {
  days?: number | undefined;
  weeks?: number | undefined;
  months?: number | undefined;
}

/** A `YYYY-MM-DD` day as a date object; the view only makes readable days. */
function readDay(text: string): CalendarDate {
  const day = parseIsoDate(text);
  if (!day) throw new RangeError(`Not a YYYY-MM-DD day: ${text}`);
  return day;
}

/** The calendars whose months the date library counts, by their Unicode names. */
const countedCalendars = [
  'gregory',
  'buddhist',
  'coptic',
  'ethioaa',
  'ethiopic',
  'hebrew',
  'indian',
  'islamic-civil',
  'islamic-tbla',
  'islamic-umalqura',
  'iso8601',
  'japanese',
  'persian',
  'roc',
] as const;

/** A calendar whose months the date library counts, by its Unicode name (`persian`). */
type CalendarSystem = (typeof countedCalendars)[number];

function isCountedCalendar(name: string): name is CalendarSystem {
  return countedCalendars.some((counted) => counted === name);
}

function readLocaleCalendar(locale: string): string {
  return getDateTimeFormat(locale, { timeZone: 'UTC' }).resolvedOptions().calendar;
}

/**
 * The calendar a locale counts its months in (Persian in `fa-IR`), which month views lay out; the
 * Gregorian calendar where the locale's has the same months, since an era of its years may begin
 * inside one, and where the date library does not count the locale's (Chinese, `islamic`).
 */
export function getLocaleCalendar(locale: string): CalendarSystem {
  const calendar = readLocaleCalendar(locale);
  return isCountedCalendar(calendar) && !hasGregorianMonths(calendar) ? calendar : 'gregory';
}

/** The calendar a locale writes the days of `getLocaleCalendar` in, with its own years and eras. */
export function getWrittenCalendar(locale: string): string {
  const calendar = readLocaleCalendar(locale);
  return hasGregorianMonths(calendar) ? calendar : getLocaleCalendar(locale);
}

/** A `YYYY-MM-DD` day in `calendar`, for counting months there; `toString` writes it back. */
function readDayIn(text: string, calendar: CalendarSystem | undefined): CalendarDate {
  const day = readDay(text);
  return calendar ? toCalendar(day, createCalendar(calendar)) : day;
}

/**
 * The day `amount` away from `day`; a month shift counts the months of `calendar` (Gregorian by
 * default) and keeps the day of the month where it can.
 */
export function shiftDay(day: string, amount: DayShift, calendar?: CalendarSystem): string {
  const { days = 0, weeks = 0, months = 0 } = amount;
  return readDayIn(day, calendar).add({ days, weeks, months }).toString();
}

/** Orders two days in calendar order, for sorting. */
export function compareDays(first: string, second: string): number {
  return Number(first > second) - Number(first < second);
}

/** The day an instant falls on in `timeZone`. */
export function getDayOf(instant: number, timeZone: string): string {
  return toZoneDate(instant, timeZone).toString();
}

/** The epoch milliseconds a day starts at in `timeZone`. */
export function getDayStart(day: string, timeZone: string): number {
  return toZoned(readDay(day), timeZone).toDate().getTime();
}

/** An instant's wall-clock time of day in `timeZone`, in hours since midnight, as clocks read it. */
export function getWallHours(instant: number, timeZone: string): number {
  const zoned = fromDate(new Date(instant), timeZone);
  return zoned.hour + zoned.minute / 60 + zoned.second / 3600 + zoned.millisecond / 3_600_000;
}

/** Whether an instant's wall-clock time occurs twice in `timeZone`, as when clocks go back. */
export function isRepeatedTime(instant: number, timeZone: string): boolean {
  const wall = toCalendarDateTime(fromDate(new Date(instant), timeZone));
  return toZoned(wall, timeZone, 'earlier').compare(toZoned(wall, timeZone, 'later')) !== 0;
}

/**
 * Where weeks start, on `firstDayOfWeek` when given, else on the locale's first day; and the
 * calendar months are counted in, the locale's own (`getLocaleCalendar`) or else Gregorian.
 */
export interface CalendarWeekStart {
  locale: string;
  firstDayOfWeek?: TimeScaleWeekday | undefined;
  calendar?: CalendarSystem | undefined;
}

/** The days of the week holding `day`, from the week's first day. */
export function getWeekDays(day: string, week: CalendarWeekStart): string[] {
  const first = startOfWeek(readDay(day), week.locale, week.firstDayOfWeek);
  return Array.from({ length: 7 }, (_, index) => first.add({ days: index }).toString());
}

/** The weeks that show the month holding `day`, each from the week's first day. */
export function getMonthWeeks(day: string, week: CalendarWeekStart): string[][] {
  const first = readDayIn(day, week.calendar).set({ day: 1 });
  const last = first.add({ months: 1 }).subtract({ days: 1 });
  const weeks: string[][] = [];
  for (
    let start = startOfWeek(first, week.locale, week.firstDayOfWeek);
    start.compare(last) <= 0;
    start = start.add({ weeks: 1 })
  ) {
    weeks.push(getWeekDays(start.toString(), week));
  }
  return weeks;
}

/** The period a view shows, which its toolbar and PageUp/PageDown move the focused day by. */
export type CalendarPeriod = 'month' | 'week' | 'day';

const periodUnits: Readonly<Record<CalendarPeriod, keyof DayShift>> = {
  month: 'months',
  week: 'weeks',
  day: 'days',
};

/** The day `step` periods away from `day`: months of `calendar`, weeks, or days. */
export function shiftPeriod(
  day: string,
  { period, step }: { period: CalendarPeriod; step: number },
  calendar?: CalendarSystem,
): string {
  return shiftDay(day, { [periodUnits[period]]: step }, calendar);
}

/** The days of the month of `calendar` holding `day`, from its first to its last. */
export function getMonthDays(day: string, calendar?: CalendarSystem): string[] {
  const first = readDayIn(day, calendar).set({ day: 1 });
  const length = first.add({ months: 1 }).subtract({ days: 1 }).day;
  return Array.from({ length }, (_, index) => first.add({ days: index }).toString());
}

/** The first day of the month of `calendar` holding `day`. */
export function getMonthStart(day: string, calendar?: CalendarSystem): string {
  return readDayIn(day, calendar).set({ day: 1 }).toString();
}

/** Whether two days fall in the same month of `calendar`. */
export function isSameMonth(first: string, second: string, calendar?: CalendarSystem): boolean {
  if (!calendar) return first.slice(0, 7) === second.slice(0, 7);
  const [a, b] = [readDayIn(first, calendar), readDayIn(second, calendar)];
  return a.era === b.era && a.year === b.year && a.month === b.month;
}

/** The day a key moves a calendar grid's focused day to, or `null` for any other key. */
export function moveFocusedDay(
  day: string,
  {
    key,
    period,
    isRightToLeft,
    week,
  }: { key: string; period: CalendarPeriod; isRightToLeft: boolean; week: CalendarWeekStart },
): string | null {
  const moves = new Map<string, () => string>([
    ['ArrowLeft', () => shiftDay(day, { days: isRightToLeft ? 1 : -1 })],
    ['ArrowRight', () => shiftDay(day, { days: isRightToLeft ? -1 : 1 })],
    ['ArrowUp', () => shiftDay(day, { weeks: -1 })],
    ['ArrowDown', () => shiftDay(day, { weeks: 1 })],
    ['Home', () => getWeekDays(day, week)[0] ?? day],
    ['End', () => getWeekDays(day, week)[6] ?? day],
    ['PageUp', () => shiftPeriod(day, { period, step: -1 }, week.calendar)],
    ['PageDown', () => shiftPeriod(day, { period, step: 1 }, week.calendar)],
  ]);
  return moves.get(key)?.() ?? null;
}

/** The days of the period on show: the focused day's month or week, or the focused day alone. */
export function getPeriodDays(
  period: CalendarPeriod,
  focused: string,
  week: CalendarWeekStart,
): string[] {
  if (period === 'day') return [focused];
  return period === 'month' ? getMonthDays(focused, week.calendar) : getWeekDays(focused, week);
}
