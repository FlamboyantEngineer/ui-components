// Map instant limits onto the wall times that the time columns can actually write. A spring
// gap splits the day. A repeated time belongs to the occurrence with the selected offset.

import { Time, toCalendarDateTime, toZoned } from '../../primitives/index.js';
import { findOffsetChange, toZoneDate } from '../../utils/zone-time.js';
import { type DateBounds, type DateValueOptions, readDateTimeInstant } from './date-values.js';
import { type DayBounds, type TimeParts, wholeDay } from './time-columns-model.js';

interface SelectedDay {
  /** Start of the calendar date on a UTC clock, before applying a zone offset. */
  midnight: Date;
  offset?: number | undefined;
}

interface DayInterval extends DayBounds {
  /** Epoch milliseconds at wall second zero using this interval's offset. */
  origin: number;
}

function dayIntervals(selected: SelectedDay, zone: string | undefined): DayInterval[] {
  const midnight = selected.midnight.getTime();
  const [full] = wholeDay;
  if (!zone) return [{ ...full, origin: midnight }];
  const day = toZoneDate(selected.midnight, 'UTC');
  const first = toZoned(day, zone);
  const last = toZoned(toCalendarDateTime(day, new Time(23, 59, 59)), zone, 'later');
  const origin = midnight - first.offset;
  const start = first.toDate().getTime();
  const min = (start - origin) / 1000;
  if (first.offset === last.offset) return [{ ...full, min, origin }];
  const change = findOffsetChange(start, last.toDate().getTime(), zone);
  const nextOrigin = midnight - last.offset;
  const before = (change - origin) / 1000;
  const after = (change - nextOrigin) / 1000;
  // Fall back through the same digits only once, preserving the selected occurrence.
  const split = selected.offset === last.offset ? after : before;
  return [
    { min, max: Math.min(split, before) - 1, origin },
    { min: Math.max(split, after), max: full.max, origin: nextOrigin },
  ];
}

/** The day projected onto wall seconds, retaining each offset to write a chosen time back. */
export function resolveTimeDay(
  selected: SelectedDay,
  limits: DateBounds,
  options: DateValueOptions,
) {
  const intervals = dayIntervals(selected, options.timeZone);
  const min = readDateTimeInstant(limits.minValue, options) ?? -Infinity;
  const max = readDateTimeInstant(limits.maxValue, options) ?? Infinity;
  const bounds = intervals.map((interval) => ({
    min: Math.max(interval.min, (min - interval.origin) / 1000),
    max: Math.min(interval.max, (max - interval.origin) / 1000),
  }));
  const instantAt = ({ hour, minute, second }: TimeParts) => {
    const seconds = hour * 3600 + minute * 60 + second;
    const interval = intervals.find((part) => seconds >= part.min && seconds <= part.max);
    return interval ? new Date(interval.origin + seconds * 1000) : undefined;
  };
  return { bounds, instantAt };
}
