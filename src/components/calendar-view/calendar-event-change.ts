// Moving and resizing an event by days and minutes of the wall clock, in the calendar's zone
// (specs/CALENDAR-VIEW.md, UIC-CALENDAR-VIEW-6).

import { fromDate, toCalendarDateTime, toZoned } from '../../primitives/index.js';
import { readInlineKeys } from '../../utils/arrow-keys.js';
import { type EditKey, isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { shiftDay } from './calendar-days.js';
import { toEventText } from './calendar-event-range.js';
import type { PlacedEvent } from './calendar-layout.js';
import type { CalendarViewEvent } from './calendar-view.js';

/** A drag of an event: move the whole event, or move its start or its end alone. */
export type CalendarEventGesture = 'move' | 'start' | 'end';

/** How far a drag took an event: whole days, then minutes of the wall clock. */
export interface EventShift {
  days: number;
  minutes: number;
}

/** A drag's change: its gesture and how far it took the event. */
interface EventChange {
  gesture: CalendarEventGesture;
  shift: EventShift;
}

/** The snap of a dragged timed event, and its keyboard step, in minutes. */
export const snapMinutes = 15;

/** The least a start or end drag leaves a timed event, in minutes. */
const leastChangeMinutes = 15;

const minuteMs = 60_000;

/**
 * An instant shifted by wall-clock days and minutes in `timeZone`. A time the clocks skip resolves
 * in the direction of the shift, so an earlier shift never lands later than it started.
 */
function shiftWall(instant: number, shift: EventShift, timeZone: string): number {
  const source = fromDate(new Date(instant), timeZone);
  const wall = toCalendarDateTime(source).add({
    days: shift.days,
    minutes: shift.minutes,
  });
  const compatible = toZoned(wall, timeZone);
  const isSkipped = toCalendarDateTime(compatible).compare(wall) !== 0;
  if (isSkipped && wall.compare(toCalendarDateTime(source)) < 0) {
    return toZoned(wall, timeZone, 'earlier').toDate().getTime();
  }
  if (compatible.offset === source.offset) return compatible.toDate().getTime();
  // When clocks go back, keep a move within the second pass on that pass.
  const later = toZoned(wall, timeZone, 'later');
  return (later.offset === source.offset ? later : compatible).toDate().getTime();
}

/**
 * An all-day event moved by whole days, or its first or last day moved, never past the other. An
 * event without an end that gains a later end, or an earlier start, is given one.
 */
function changeAllDay(
  placed: PlacedEvent,
  gesture: CalendarEventGesture,
  days: number,
): CalendarViewEvent {
  const { event, startDay, endDay } = placed;
  if (gesture === 'end') {
    const end = shiftDay(endDay, { days });
    // An event without an end lasts its start day, as it would ending there.
    if (end <= startDay && event.end === undefined) return event;
    return { ...event, end: end < startDay ? startDay : end };
  }
  if (gesture === 'start') {
    const start = shiftDay(startDay, { days });
    const bounded = start > endDay ? endDay : start;
    return bounded === startDay ? event : { ...event, start: bounded, end: endDay };
  }
  const moved = { ...event, start: shiftDay(startDay, { days }) };
  return event.end === undefined ? moved : { ...moved, end: shiftDay(endDay, { days }) };
}

/**
 * A timed event moved on the wall clock, keeping its elapsed length, or its start or end moved,
 * leaving it at least `leastChangeMinutes` long. An event without an end keeps none when it moves,
 * and is given its end when its start moves.
 */
function changeTimed(
  placed: PlacedEvent,
  { gesture, shift }: EventChange,
  timeZone: string,
): CalendarViewEvent {
  const { event } = placed;
  const least = leastChangeMinutes * minuteMs;
  const write = (instant: number) => toEventText(instant, event.start, timeZone);
  if (gesture === 'end') {
    const end = Math.max(shiftWall(placed.end, shift, timeZone), placed.start + least);
    return end === placed.end ? event : { ...event, end: write(end) };
  }
  if (gesture === 'start') {
    const start = Math.min(shiftWall(placed.start, shift, timeZone), placed.end - least);
    return start === placed.start
      ? event
      : { ...event, start: write(start), end: event.end ?? write(placed.end) };
  }
  const start = shiftWall(placed.start, shift, timeZone);
  if (start === placed.start) return event;
  const moved = { ...event, start: write(start) };
  if (event.end === undefined) return moved;
  return { ...moved, end: write(start + placed.end - placed.start) };
}

/**
 * The event a drag's shift makes, or `null` when the shift changes nothing: a move shifts its
 * start and end alike, keeping its length; a start or end drag shifts that end only. All-day
 * events change by whole days; timed events by days and wall-clock minutes, so a move across a change of
 * the clocks keeps its wall-clock start.
 */
export function changeEvent(
  placed: PlacedEvent,
  change: EventChange,
  timeZone: string,
): CalendarViewEvent | null {
  const { gesture, shift } = change;
  if (shift.days === 0 && shift.minutes === 0) return null;
  const next = placed.isAllDay
    ? changeAllDay(placed, gesture, shift.days)
    : changeTimed(placed, change, timeZone);
  return next.start === placed.event.start && next.end === placed.event.end ? null : next;
}

/**
 * The shift one arrow key asks for: Left and Right a day (mirrored right to left); Up and Down
 * `snapMinutes` on a time grid, else a week. A bar changes by whole days only. Only plain arrows
 * step: an arrow with Shift, Control, Alt or Meta is a shortcut of the browser or the host, and a
 * composing or handled key belongs to whoever has it.
 */
export function readKeyShift(
  key: EditKey & { key: string; shiftKey: boolean },
  placement: 'bar' | 'block',
  isRtl: boolean,
): EventShift | null {
  if (key.shiftKey || !isFreeEditKey(key)) return null;
  const { forward, backward: back } = readInlineKeys(isRtl);
  if (key.key === forward) return { days: 1, minutes: 0 };
  if (key.key === back) return { days: -1, minutes: 0 };
  const step = key.key === 'ArrowDown' ? 1 : key.key === 'ArrowUp' ? -1 : 0;
  if (step === 0) return null;
  return placement === 'block'
    ? { days: 0, minutes: step * snapMinutes }
    : { days: step * 7, minutes: 0 };
}
