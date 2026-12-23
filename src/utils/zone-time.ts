// Instants read in a time zone: the day one falls on, and where the zone's offset changes.

import { type CalendarDate, fromDate, toCalendarDate } from '../primitives/index.js';

/** The calendar day an instant falls on in a time zone. */
export function toZoneDate(at: Date | number, timeZone: string): CalendarDate {
  return toCalendarDate(fromDate(new Date(at), timeZone));
}

/**
 * The first millisecond after `start` with another offset from UTC, when the offset at `end`
 * differs and changes once between them.
 */
export function findOffsetChange(start: number, end: number, timeZone: string): number {
  const offsetAt = (at: number) => fromDate(new Date(at), timeZone).offset;
  const offset = offsetAt(start);
  let left = start + 1;
  let right = end;
  while (left < right) {
    const middle = left + Math.floor((right - left) / 2);
    if (offsetAt(middle) === offset) left = middle + 1;
    else right = middle;
  }
  return left;
}
