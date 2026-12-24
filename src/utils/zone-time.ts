// Where the offset of a time zone changes.

import { fromDate } from '../primitives/index.js';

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
