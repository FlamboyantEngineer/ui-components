import { formatIsoDate, fromDate, toCalendarDateTime, toZoned } from '../../primitives/index.js';

/** Whether a date-time text names its offset or zone, rather than a wall clock. */
function isAnchored(text: string): boolean {
  // Anchored at the first `T`, so a text of many `T`s is read once, not once per `T`.
  return /^[^T]*T.*(?:Z|[+-]\d{2}(?::?\d{2})?|\])$/i.test(text);
}

/** A bracketed zone name ending a date-time text, as in `…-04:00[America/New_York]`. */
// No `[` inside, so each `[` is read only to the next one: a text of many `[` stays linear.
const zoneName = /\[[^[\]]*\]$/;

/**
 * A date-time a gesture wrote, in the form of the event's start: with its offset and zone name
 * when the start names a zone, with its offset alone when the start gives an offset or `Z` (a text
 * `Date` reads), else as the wall clock in the calendar's zone. A wall time on the second pass
 * of a repeated hour needs its offset to recover the same instant when the host applies the edit.
 */
export function toEventText(instant: number, like: string, timeZone: string): string {
  const zoned = fromDate(new Date(instant), timeZone);
  if (!isAnchored(like)) {
    const wall = toCalendarDateTime(zoned);
    if (toZoned(wall, timeZone).offset === zoned.offset) {
      return wall.second || wall.millisecond ? wall.toString() : formatIsoDate(wall);
    }
  }
  const text = zoned.toString();
  return zoneName.test(like) ? text : text.replace(zoneName, '');
}
