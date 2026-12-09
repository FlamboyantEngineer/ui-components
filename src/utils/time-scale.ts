// Time scales: ISO 8601 dates to positions, with calendar ticks and their labels (specs/SCALES.md).

import {
  type CalendarDate,
  fromDate,
  getLocalTimeZone,
  parseIsoDate,
  startOfWeek,
  toCalendarDate,
  toZoned,
} from '../primitives/index.js';
import { getDateTimeFormat } from './intl-format.js';
import { createLinearScale, type ScaleInterval, type ScaleTick } from './linear-scale.js';
import { readTimeInstant } from './read-time-instant.js';

/** The calendar unit between a time scale's ticks. */
export type TimeScaleUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';

/** The unit between ticks: a calendar unit, or hours and minutes for a domain shorter than days. */
export type TimeTickUnit = TimeScaleUnit | 'hour' | 'minute';

export interface TimeScaleOptions {
  /** The first and last instants, as ISO 8601 dates (`2026-03-01`) or date-times. */
  domain: readonly [string, string];
  /** The positions they map to, such as pixels; reversed ends flip the scale. */
  range: ScaleInterval;
  /** The IANA time zone whose calendar places ticks and reads dates. Defaults to the runtime's. */
  timeZone?: string | undefined;
  /** BCP 47 locale of the labels and the first day of the week. Defaults to the runtime's. */
  locale?: string | undefined;
  /** The day week ticks fall on, instead of the locale's first day of the week. */
  firstDayOfWeek?: TimeScaleWeekday | undefined;
}

/** A day of the week, as weeks name their first day. */
export type TimeScaleWeekday = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

/** Where weeks start: on `firstDayOfWeek` when given, else on the locale's first day. */
interface WeekStart {
  locale: string;
  firstDayOfWeek?: TimeScaleWeekday | undefined;
}

export interface TimeTickOptions {
  /** The unit between ticks. Defaults to the smallest whose ticks number at most `count`. */
  unit?: TimeTickUnit | undefined;
  /** The most ticks a chosen unit makes. Defaults to 8. */
  count?: number | undefined;
}

export interface TimeScale {
  readonly domain: readonly [string, string];
  readonly range: ScaleInterval;
  /** The position of an ISO 8601 date or date-time; `NaN` for text that is not one. */
  map(value: string): number;
  /** The position of an instant in epoch milliseconds, for a caller that has read its values already. */
  mapInstant(instant: number): number;
  /** The instant at a position, as an ISO 8601 date-time in UTC; empty for a non-finite position. */
  invert(position: number): string;
  /**
   * The starts of calendar units inside the domain, as `YYYY-MM-DD` dates in increasing order, or
   * for hours and minutes the instants as ISO 8601 date-times in UTC.
   */
  ticks(options?: TimeTickOptions): Array<ScaleTick<string>>;
  /** An ISO 8601 date or date-time as the label of a tick of `unit`. */
  format(value: string, unit: TimeTickUnit): string;
}

/**
 * How ticks step: one unit at a time, or several years for long domains. `every` keeps one tick in
 * that many, for a domain too narrow for a coarser unit to fall inside it.
 */
interface TickPlan {
  unit: TimeScaleUnit;
  step: number;
  every?: number | undefined;
}

const defaultTimeTickCount = 8;
const units: readonly TimeScaleUnit[] = ['day', 'week', 'month', 'quarter', 'year'];
const labelFormats: Readonly<Record<TimeTickUnit, Intl.DateTimeFormatOptions>> = {
  minute: { hour: 'numeric', minute: '2-digit' },
  hour: { hour: 'numeric', minute: '2-digit' },
  day: { month: 'short', day: 'numeric' },
  week: { month: 'short', day: 'numeric' },
  month: { month: 'short', year: 'numeric' },
  quarter: { month: 'short', year: 'numeric' },
  year: { year: 'numeric' },
};

/** A sub-day tick step: a unit and how many of it. */
interface ClockPlan {
  unit: 'hour' | 'minute';
  step: number;
}

/** The first and last instants of a domain, in epoch milliseconds. */
type TimeSpan = readonly [low: number, high: number];

/** The sub-day steps a domain shorter than a few days may tick at, smallest first. */
const clockPlans: readonly ClockPlan[] = [
  ...[1, 5, 15, 30].map((step) => ({ unit: 'minute' as const, step })),
  ...[1, 2, 3, 6, 12].map((step) => ({ unit: 'hour' as const, step })),
];

const clockUnitMs = { minute: 60_000, hour: 3_600_000 } as const;

/** A portion of the domain whose local clock has one UTC offset, endpoints inclusive. */
interface ClockSpan {
  start: number;
  end: number;
  offset: number;
}

/** Splits the elapsed-time axis at zone transitions, including repeated and skipped wall times. */
function clockSpans([low, high]: TimeSpan, timeZone: string): ClockSpan[] {
  const offsetAt = (at: number) => fromDate(new Date(at), timeZone).offset;
  const spans: ClockSpan[] = [];
  let start = low;
  let offset = offsetAt(start);
  // IANA zone transitions are more than a day apart. When the offset changes inside a day,
  // locate its first changed millisecond, so even a partial-hour change lands on the local grid.
  const day = 24 * clockUnitMs.hour;
  for (let at = low; at < high; at += day) {
    const end = Math.min(at + day, high);
    const next = offsetAt(end);
    if (next === offset) continue;
    let left = at + 1;
    let right = end;
    while (left < right) {
      const middle = left + Math.floor((right - left) / 2);
      if (offsetAt(middle) === offset) left = middle + 1;
      else right = middle;
    }
    spans.push({ start, end: left - 1, offset });
    start = left;
    offset = next;
  }
  spans.push({ start, end: high, offset });
  return spans;
}

/** Whole local clock boundaries, stopping before allocation when the plan exceeds its budget. */
function clockTicks(spans: readonly ClockSpan[], plan: ClockPlan, budget: number) {
  const step = clockUnitMs[plan.unit] * plan.step;
  const instants: number[] = [];
  for (const { start, end, offset } of spans) {
    const first = Math.ceil((start + offset) / step) * step - offset;
    const count = Math.floor((end - first) / step) + 1;
    if (instants.length + count > budget) return undefined;
    for (let at = first; at <= end; at += step) instants.push(at);
  }
  return { unit: plan.unit, instants };
}

/** Explicit clock ticks, or the finest clock plan fitting a short date-time domain. */
function findClockTicks(
  span: TimeSpan,
  {
    unit,
    count,
    hasClock,
    countDays,
  }: TimeTickOptions & { hasClock: boolean; countDays: () => number },
  timeZone: string,
): { unit: ClockPlan['unit']; instants: number[] } | undefined {
  if (unit === 'hour' || unit === 'minute')
    return clockTicks(clockSpans(span, timeZone), { unit, step: 1 }, Infinity);
  if (unit || !hasClock || countDays() >= 3) return undefined;
  const spans = clockSpans(span, timeZone);
  const wanted = typeof count === 'number' && Number.isFinite(count) ? count : defaultTimeTickCount;
  const budget = Math.max(1, Math.round(wanted));
  let coarsest: { unit: ClockPlan['unit']; instants: number[] } | undefined;
  for (const plan of clockPlans) {
    const ticks = clockTicks(spans, plan, Math.max(budget, 1_000));
    if (!ticks || ticks.instants.length === 0) continue;
    if (ticks.instants.length <= budget) return ticks;
    coarsest = ticks;
  }
  // No step puts between one and `count` ticks inside the domain: thin the coarsest that has some.
  if (!coarsest) return undefined;
  const every = Math.ceil(coarsest.instants.length / budget);
  return {
    unit: coarsest.unit,
    instants: coarsest.instants.filter((_, index) => index % every === 0),
  };
}

function planTicks(
  { unit, count }: { unit?: TimeScaleUnit | undefined; count?: number | undefined },
  countTicks: (plan: TickPlan) => number,
): TickPlan {
  if (unit) return { unit, step: 1 };
  const wanted = typeof count === 'number' && Number.isFinite(count) ? count : defaultTimeTickCount;
  const most = Math.max(1, Math.round(wanted));
  const counts = units.map((candidate) => countTicks({ unit: candidate, step: 1 }));
  // A unit with no boundary inside the domain does not fit, however few its ticks.
  const fitting = units.findIndex(
    (_, index) => (counts[index] ?? 0) >= 1 && (counts[index] ?? 0) <= most,
  );
  if (fitting !== -1) return { unit: units[fitting] ?? 'day', step: 1 };
  if ((counts.at(-1) ?? 0) > most) {
    let step = 2;
    while (countTicks({ unit: 'year', step }) > most) step += 1;
    if (countTicks({ unit: 'year', step }) >= 1) return { unit: 'year', step };
  }
  // Every unit has either no boundary inside the domain or too many: thin the coarsest one that has some.
  const coarsest = counts.findLastIndex((ticks) => ticks >= 1);
  if (coarsest === -1) return { unit: 'day', step: 1 };
  return {
    unit: units[coarsest] ?? 'day',
    step: 1,
    every: Math.ceil((counts[coarsest] ?? 0) / most),
  };
}

/** The start of the unit holding `date`; years align to multiples of the step. */
function floorToUnit(date: CalendarDate, plan: TickPlan, week: WeekStart): CalendarDate {
  switch (plan.unit) {
    case 'day':
      return date;
    case 'week':
      return startOfWeek(date, week.locale, week.firstDayOfWeek);
    case 'month':
      return date.set({ day: 1 });
    case 'quarter':
      return date.set({ month: date.month - ((date.month - 1) % 3), day: 1 });
    case 'year':
      return date.set({ year: Math.floor(date.year / plan.step) * plan.step, month: 1, day: 1 });
  }
}

/** `date` moved by `count` units, which may be negative; month ends clamp (Jan 31 + 1 month is Feb 28). */
function shiftByUnits(date: CalendarDate, unit: TimeScaleUnit, count: number): CalendarDate {
  switch (unit) {
    case 'day':
      return date.add({ days: count });
    case 'week':
      return date.add({ weeks: count });
    case 'month':
      return date.add({ months: count });
    case 'quarter':
      return date.add({ months: 3 * count });
    case 'year':
      return date.add({ years: count });
  }
}

function addUnit(date: CalendarDate, plan: TickPlan, week: WeekStart): CalendarDate | undefined {
  const next = shiftByUnits(date, plan.unit, plan.unit === 'year' ? plan.step : 1);
  // Calendar arithmetic clamps at its supported limit, sometimes between unit boundaries.
  return next.compare(date) > 0 && floorToUnit(next, plan, week).compare(next) === 0
    ? next
    : undefined;
}

/**
 * The first day of the calendar `unit` holding a `YYYY-MM-DD` date, as a `YYYY-MM-DD` date; weeks
 * start on `firstDayOfWeek` when given, else on the first day of the week of `locale` (the runtime's
 * by default). Empty for a text that is not a date.
 */
export function floorToTimeUnit(
  date: string,
  unit: TimeScaleUnit,
  week: Pick<TimeScaleOptions, 'locale' | 'firstDayOfWeek'> = {},
): string {
  const parsed = parseIsoDate(date);
  const locale = week.locale ?? getDateTimeFormat(undefined).resolvedOptions().locale;
  const start = { locale, firstDayOfWeek: week.firstDayOfWeek };
  return parsed ? floorToUnit(parsed, { unit, step: 1 }, start).toString() : '';
}

/**
 * A `YYYY-MM-DD` date moved by `count` calendar units (negative counts move back), as a
 * `YYYY-MM-DD` date. A day past the end of the target month clamps to its last day. Empty for a
 * text that is not a date.
 */
export function addTimeUnits(date: string, unit: TimeScaleUnit, count: number): string {
  const parsed = parseIsoDate(date);
  return parsed && Number.isFinite(count)
    ? shiftByUnits(parsed, unit, Math.trunc(count)).toString()
    : '';
}

/** Writes a tick's label in the scale's locale and time zone, and places it with `map`. */
function createTickWriter({
  locale,
  timeZone,
  map,
}: {
  locale: string;
  timeZone: string;
  map: (value: string) => number;
}) {
  const format = (value: string, unit: TimeTickUnit) => {
    const instant = readTimeInstant(value, timeZone);
    if (!Number.isFinite(instant)) return '';
    return getDateTimeFormat(locale, { timeZone, ...labelFormats[unit] }).format(instant);
  };
  const toTick = (value: string, unit: TimeTickUnit) => ({
    value,
    position: map(value),
    label: format(value, unit),
  });
  return { format, toTick };
}

/**
 * A time scale from a domain of ISO 8601 instants to a range of positions, linear in elapsed time,
 * with ticks at the starts of calendar days, weeks, months, quarters or years in its time zone.
 */
export function createTimeScale(options: TimeScaleOptions): TimeScale {
  const timeZone = options.timeZone ?? getLocalTimeZone();
  const locale = options.locale ?? getDateTimeFormat(undefined).resolvedOptions().locale;
  const week = { locale, firstDayOfWeek: options.firstDayOfWeek };
  const start = readTimeInstant(options.domain[0], timeZone);
  const end = readTimeInstant(options.domain[1], timeZone);
  const isReadable = Number.isFinite(start) && Number.isFinite(end);
  const linear = createLinearScale({ domain: [start, end], range: options.range });
  const instantOf = (date: CalendarDate) => toZoned(date, timeZone).toDate().getTime();
  const mapInstant = (instant: number) => (isReadable ? linear.map(instant) : Number.NaN);
  const map = (value: string) => mapInstant(readTimeInstant(value, timeZone));
  const hasClock = options.domain.some((text) => text.includes('T'));
  const { format, toTick } = createTickWriter({ locale, timeZone, map });
  const ticks = (tickOptions: TimeTickOptions = {}) => {
    if (!isReadable) return [];
    const [low, high] = [Math.min(start, end), Math.max(start, end)];
    const lowDate = toCalendarDate(fromDate(new Date(low), timeZone));
    const highDate = toCalendarDate(fromDate(new Date(high), timeZone));
    const firstYear = lowDate.year + (instantOf(lowDate.set({ month: 1, day: 1 })) < low ? 1 : 0);
    const firstTick = (plan: TickPlan) => {
      if (plan.unit === 'year') {
        const year = Math.ceil(firstYear / plan.step) * plan.step;
        return year > lowDate.calendar.getYearsInEra(lowDate)
          ? undefined
          : lowDate.set({ year, month: 1, day: 1 });
      }
      const date = floorToUnit(lowDate, plan, week);
      return instantOf(date) < low ? addUnit(date, plan, week) : date;
    };
    const countTicks = (plan: TickPlan) => {
      if (plan.unit === 'year') {
        return Math.max(
          0,
          Math.floor(highDate.year / plan.step) - Math.ceil(firstYear / plan.step) + 1,
        );
      }
      const first = firstTick(plan);
      if (!first || instantOf(first) > high) return 0;
      if (plan.unit === 'day' || plan.unit === 'week') {
        const days = highDate.calendar.toJulianDay(highDate) - first.calendar.toJulianDay(first);
        return Math.floor(days / (plan.unit === 'week' ? 7 : 1)) + 1;
      }
      const months = (highDate.year - first.year) * 12 + highDate.month - first.month;
      return Math.floor(months / (plan.unit === 'quarter' ? 3 : 1)) + 1;
    };
    const countDays = () => countTicks({ unit: 'day', step: 1 });
    const clock = findClockTicks([low, high], { ...tickOptions, hasClock, countDays }, timeZone);
    if (clock) return clock.instants.map((at) => toTick(new Date(at).toISOString(), clock.unit));
    const plan = planTicks(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- tick options name a time scale unit when they name one
      { unit: tickOptions.unit as TimeScaleUnit | undefined, count: tickOptions.count },
      countTicks,
    );
    let date = firstTick(plan);
    const result: Array<ScaleTick<string>> = [];
    const every = plan.every ?? 1;
    for (let index = 0; date && instantOf(date) <= high; index += 1) {
      if (index % every === 0) result.push(toTick(date.toString(), plan.unit));
      date = addUnit(date, plan, week);
    }
    return result;
  };
  return {
    domain: options.domain,
    range: linear.range,
    map,
    mapInstant,
    invert: (position) => {
      const date = new Date(linear.invert(position));
      return isReadable && Number.isFinite(date.getTime()) ? date.toISOString() : '';
    },
    ticks,
    format,
  };
}
