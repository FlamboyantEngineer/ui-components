'use client';

// The keys of a segment that the building block leaves unfinished (specs/DATE-TIME-FIELD.md,
// UIC-DATE-TIME-FIELD-1.3 and 4.2): a step of a zoned date across a clock change, and Enter.

import { type ContextType, type RefObject, useContext, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { DateFieldStateContext, TimeFieldStateContext } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { useLatest } from '../../utils/use-latest.js';
import { DateStepContext } from './date-entry.js';

type SegmentGroupState = NonNullable<ContextType<typeof DateFieldStateContext>>;
type Segment = SegmentGroupState['segments'][number];
type SegmentType =
  | 'era'
  | 'year'
  | 'month'
  | 'day'
  | 'hour'
  | 'minute'
  | 'second'
  | 'dayPeriod'
  | 'literal'
  | 'timeZoneName';

/** How far each key steps, and how far Page Up and Page Down step a part, as the building block's do. */
const keySteps = new Map<string, { direction: 1 | -1; isPage: boolean }>([
  ['ArrowUp', { direction: 1, isPage: false }],
  ['ArrowDown', { direction: -1, isPage: false }],
  ['PageUp', { direction: 1, isPage: true }],
  ['PageDown', { direction: -1, isPage: true }],
]);
const pageSteps: Partial<Record<SegmentType, number>> = { year: 5, month: 2, day: 7 };

/** A filled segment's number moved by `amount` within its limits, wrapping around. */
function wrapNumber(segment: Segment, amount: number): number {
  const { value, minValue = 0, maxValue = 0 } = segment;
  const count = maxValue - minValue + 1;
  return minValue + (((((value ?? minValue) - minValue + amount) % count) + count) % count);
}

interface ShownDate {
  year?: number;
  month?: number;
  day?: number;
}

/** The date parts the segments show, which may differ from the value's (30 February). */
function readShownDate({ segments }: SegmentGroupState) {
  const parts: ShownDate = {};
  for (const { type, value } of segments) {
    if ((type === 'year' || type === 'month' || type === 'day') && value !== null) {
      parts[type] = value;
    }
  }
  return parts;
}

/** The zoned date and time a group's segments show, or `null` for a group without one. */
function readShownTime(state: SegmentGroupState) {
  const { value } = state;
  return value && 'timeZone' in value ? value.set(readShownDate(state)) : null;
}

type ZonedTime = NonNullable<ReturnType<typeof readShownTime>>;

/** What `segment` steps to, and the wall time it gives; `null` for a part that keeps the offset right. */
function planStep(shown: ZonedTime, segment: Segment, amount: number) {
  const { type } = segment;
  switch (type) {
    case 'month':
    case 'day': {
      const number = wrapNumber(segment, amount);
      return { number, time: shown.set({ [type]: number }) };
    }
    case 'dayPeriod':
      return {
        number: wrapNumber(segment, amount),
        time: shown.set({ hour: (shown.hour + 12) % 24 }),
      };
    case 'year':
    case 'era': {
      const time = shown.cycle(type, amount, { round: type === 'year' });
      return { number: time.era === shown.era ? time.year : null, time };
    }
    default:
      return null;
  }
}

/**
 * Steps a date part or the day period of a zoned value whose wall time gets another UTC offset by
 * the step, and says whether it did. The building block's own step keeps the old offset there, so
 * it takes the result for an unfinished entry; setting the part drops the offset.
 */
function stepAcrossClockChange(state: SegmentGroupState, type: SegmentType, amount: number) {
  const shown = readShownTime(state);
  const segment = state.segments.find((entry) => entry.type === type);
  if (!shown || !segment || segment.isPlaceholder) return false;
  const step = planStep(shown, segment, amount);
  if (!step || step.time.offset === shown.offset) return false;
  // A step into another era changes two segments at once.
  if (step.number === null) state.setValue(step.time);
  else state.setSegment(type, step.number);
  return true;
}

/** Steps a segment of the group around by one, up for later and down for earlier, as its arrow keys do. */
export function useSegmentStep(): (type: SegmentType, direction: 1 | -1) => void {
  const dateState = useContext(DateFieldStateContext);
  const timeState = useContext(TimeFieldStateContext);
  const state = dateState ?? timeState;
  return (type, direction) => {
    if (!state || stepAcrossClockChange(state, type, direction)) return;
    if (direction > 0) state.increment(type);
    else state.decrement(type);
  };
}

function hasModifier(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
}

/**
 * Listens to a segment's keys before the building block does: a step across a clock change is made
 * here, and Enter finishes the entry as leaving the segments does (30 February becomes the 28th, a
 * time the clocks skip the one after the gap), then commits it. `ref` is the segment's element.
 */
export function useSegmentKeys(ref: RefObject<HTMLElement | null>, type: SegmentType): void {
  const dateState = useContext(DateFieldStateContext);
  const timeState = useContext(TimeFieldStateContext);
  const { finish } = useContext(DateStepContext);
  const latest = useLatest({ state: dateState ?? timeState, type, finish });
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const current = latest.current;
      const { state } = current;
      if (!state || isComposingKey(event)) return;
      if (event.key === 'Enter') {
        flushSync(() => state.confirmPlaceholder());
        // The entry it confirmed is the value of the render that just committed.
        latest.current.finish();
        return;
      }
      const step = keySteps.get(event.key);
      if (!step || hasModifier(event) || state.isDisabled || state.isReadOnly) return;
      const size = step.isPage ? (pageSteps[current.type] ?? 1) : 1;
      if (!stepAcrossClockChange(state, current.type, step.direction * size)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    element.addEventListener('keydown', onKeyDown);
    return () => element.removeEventListener('keydown', onKeyDown);
  }, [ref, latest]);
}
