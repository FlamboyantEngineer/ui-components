// Where the offset of a time zone changes, and the times that repeat there.

import { fromDate, toCalendarDateTime, toZoned } from '../primitives/index.js';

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

/** Whether an instant's wall-clock time occurs twice in `timeZone`, as when clocks go back. */
export function isRepeatedTime(instant: number, timeZone: string): boolean {
  const wall = toCalendarDateTime(fromDate(new Date(instant), timeZone));
  return toZoned(wall, timeZone, 'earlier').compare(toZoned(wall, timeZone, 'later')) !== 0;
}
