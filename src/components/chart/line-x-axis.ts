// The x axis of a line chart: ISO 8601 dates on a time scale, or numbers on a linear one.

import { getDateTimeFormat } from '../../utils/intl-format.js';
import { createLinearScale, type ScaleTick } from '../../utils/linear-scale.js';
import { readTimeInstant } from '../../utils/read-time-instant.js';
import { createTimeScale } from '../../utils/time-scale.js';
import { isRepeatedTime } from '../../utils/zone-time.js';
import { getValueFormat } from './value-format.js';

/** Where a value sits along a line chart's x axis: an ISO 8601 date or date-time, or a number. */
export type LineChartX = string | number;

interface LineXAxisOptions {
  /** Every x value drawn. */
  values: readonly LineChartX[];
  /** The positions the lowest and highest values map to. */
  range: readonly [number, number];
  /** About how many ticks to make. */
  tickCount: number;
  timeZone: string;
  locale: string;
  /** Reads x values; defaults to a reader made for `values`. Pass one kept across box changes. */
  read?: LineXReader | undefined;
}

/** Reads an x value as a sortable number: a number as itself, a text as its instant in epoch milliseconds, `NaN` when unreadable. */
export type LineXReader = (value: LineChartX) => number;

export interface LineXAxis {
  /** The x value as a sortable number (epoch milliseconds for dates); `NaN` when unreadable. */
  read(value: LineChartX): number;
  /** The position of an x value. */
  map(value: LineChartX): number;
  /** The position of an x value already read (`read`), without reading it again. */
  mapPosition(position: number): number;
  /** The x value as text: a medium date (with the time for a date-time), or a number. */
  format: (value: LineChartX) => string;
  ticks: Array<ScaleTick<LineChartX>>;
}

const dateOnly = /^\d{4}-\d{2}-\d{2}$/;

const isText = (value: LineChartX): value is string => typeof value === 'string';
const isNumber = (value: LineChartX): value is number => typeof value === 'number';
/** The lowest and highest readable values, or `undefined` without any. */
function findExtent<T extends LineChartX>(
  values: readonly LineChartX[],
  read: (value: T) => number,
  isKind: (value: LineChartX) => value is T,
) {
  let extent: [T, T] | undefined;
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    if (!isKind(value)) continue;
    const at = read(value);
    if (!Number.isFinite(at)) continue;
    extent ??= [value, value];
    if (at < low) {
      low = at;
      extent[0] = value;
    }
    if (at >= high) {
      high = at;
      extent[1] = value;
    }
  }
  return extent;
}

/**
 * A reader of a line chart's x values that reads each distinct text once, in one pass over
 * `series`: a date or date-time goes through a time-zone conversion that costs microseconds, so
 * every later use (the value extent, the x extent, the placing, the labels) is a lookup. A value not
 * in `series` is read when asked. Numbers read as themselves. Make it once per series and time zone,
 * not per box size. `readText` converts one text (the time scale's reading by default).
 */
export function createLineXReader(
  series: ReadonlyArray<{ points: ReadonlyArray<{ x: LineChartX }> }>,
  timeZone: string,
  readText: (text: string, timeZone: string) => number = readTimeInstant,
): LineXReader {
  const instants = new Map<string, number>();
  for (const { points } of series) {
    for (const { x } of points) {
      if (typeof x === 'string' && !instants.has(x)) instants.set(x, readText(x, timeZone));
    }
  }
  return (value) =>
    typeof value === 'number' ? value : (instants.get(value) ?? readText(value, timeZone));
}

// The parts of the medium date and short time styles, which take no fraction or zone themselves.
const minuteParts = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const satisfies Intl.DateTimeFormatOptions;
const clockParts = {
  minute: minuteParts,
  second: { ...minuteParts, second: '2-digit' },
  fraction: { ...minuteParts, second: '2-digit', fractionalSecondDigits: 3 },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;
const clockStyles = {
  minute: { dateStyle: 'medium', timeStyle: 'short' },
  second: { dateStyle: 'medium', timeStyle: 'medium' },
  fraction: clockParts.fraction,
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/** Whether two different instants fall in the same span of `length` milliseconds. */
function sharesSpan(instants: Iterable<number>, length: number): boolean {
  const spans = new Map<number, number>();
  for (const at of instants) {
    const span = Math.floor(at / length);
    const known = spans.get(span);
    if (known !== undefined && known !== at) return true;
    spans.set(span, at);
  }
  return false;
}

/** The part of a clock time that tells the axis's instants apart: minutes unless some share one. */
function findClockPrecision(
  values: readonly LineChartX[],
  read: LineXReader,
): keyof typeof clockStyles {
  const instants = new Set(values.flatMap((value) => (isText(value) ? read(value) : [])));
  if (!sharesSpan(instants, 60_000)) return 'minute';
  return sharesSpan(instants, 1000) ? 'fraction' : 'second';
}

function createTimeAxis(options: LineXAxisOptions): LineXAxis {
  const { range, timeZone, locale, tickCount } = options;
  const readAny =
    options.read ?? createLineXReader([{ points: options.values.map((x) => ({ x })) }], timeZone);
  const read: LineXReader = (value) => (typeof value === 'string' ? readAny(value) : Number.NaN);
  const extent = findExtent(options.values, read, isText);
  const scale = createTimeScale({ domain: extent ?? ['', ''], range, timeZone, locale });
  const date = getDateTimeFormat(locale, { dateStyle: 'medium', timeZone });
  const precision = findClockPrecision(options.values, read);
  const dateTime = getDateTimeFormat(locale, { ...clockStyles[precision], timeZone });
  const zoned = { ...clockParts[precision], timeZoneName: 'short', timeZone } as const;
  return {
    read,
    map: (value) => scale.mapInstant(read(value)),
    mapPosition: (position) => scale.mapInstant(position),
    format: (value) => {
      const at = read(value);
      if (!Number.isFinite(at)) return '';
      if (dateOnly.test(String(value))) return date.format(at);
      // A time the clocks repeat that day names its zone, so its two points read apart.
      if (isRepeatedTime(at, timeZone)) return getDateTimeFormat(locale, zoned).format(at);
      return dateTime.format(at);
    },
    ticks: scale.ticks({ count: tickCount }),
  };
}

/** Reads x values as numbers; anything else is unreadable. */
const readNumber: LineXReader = (value) => (typeof value === 'number' ? value : Number.NaN);

function createNumberAxis(options: LineXAxisOptions): LineXAxis {
  const read = readNumber;
  const extent = findExtent(options.values, read, isNumber);
  const scale = createLinearScale({
    domain: extent ?? [0, 0],
    range: options.range,
    tickCount: options.tickCount,
    locale: options.locale,
  });
  const labels = getValueFormat(options.locale, undefined, extent ? extent[1] - extent[0] : 0);
  return {
    read,
    map: (value) => scale.map(read(value)),
    mapPosition: (position) => scale.map(position),
    format: (value) => (Number.isFinite(read(value)) ? labels.format(read(value)) : ''),
    ticks: extent ? scale.ticks() : [],
  };
}

/**
 * The x axis of a line chart. Text values make a time axis read in `timeZone`, ticked on calendar
 * boundaries; numbers make a linear axis. The kind follows the first value; values of the other
 * kind are unreadable.
 */
export function createLineXAxis(options: LineXAxisOptions): LineXAxis {
  return typeof options.values[0] === 'number'
    ? createNumberAxis(options)
    : createTimeAxis(options);
}
