'use client';

import {
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
  useLayoutEffect,
  useRef,
} from 'react';
import { useLocale } from '../../primitives/index.js';
import {
  containsComposed,
  getComposedActiveElement,
  isFocusLost,
} from '../../utils/focus-target.js';
import { isElement } from '../../utils/is-element.js';
import { type CalendarPeriod, type CalendarWeekStart, moveFocusedDay } from './calendar-days.js';

interface CalendarGridOptions {
  /** The focused day, which holds the grid's tab stop. */
  focused: string;
  setFocused: (date: string) => void;
  /** The period on show, which PageUp and PageDown move by. */
  period: CalendarPeriod;
  /** Whether a day focused by pointer may become the focused day (days of other months may not). */
  isInPeriod: (day: string) => boolean;
  /** Where weeks start, for Home and End. */
  week: CalendarWeekStart;
}

/** A calendar grid's keyboard navigation between days and its single tab stop. */
export interface CalendarGrid {
  ref: RefObject<HTMLDivElement | null>;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
}

export const dayCellSelector = '[role="gridcell"][data-date]';

/**
 * Arrow keys, Home, End, PageUp and PageDown on a day cell move from that cell's day, make the day
 * they reach the focused day (showing its month or week), then focus its cell; focus landing in a
 * day of the period makes it the focused day, so the tab stop follows the reader. A move the owner
 * of a controlled date does not apply leaves focus where it is: a move is followed only when the
 * render it causes, in the same turn of the event loop, shows its day, and only while focus is still
 * in the grid (or was lost with the cell it left).
 */
export function useCalendarGrid({
  focused,
  setFocused,
  period,
  isInPeriod,
  week,
}: CalendarGridOptions): CalendarGrid {
  const { direction } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  /** The day a keyboard move asked for, focused once it is the focused day. */
  const pendingFocus = useRef<{ day: string } | null>(null);
  const focusDay = (day: string) =>
    ref.current?.querySelector<HTMLElement>(`${dayCellSelector}[data-date="${day}"]`)?.focus();
  // Runs after every render: a render that does not show the requested day drops the request.
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    const grid = ref.current;
    if (pending === null || !grid) return;
    pendingFocus.current = null;
    if (pending.day !== focused) return;
    const active = getComposedActiveElement(grid);
    if (isFocusLost(grid) || containsComposed(grid, active)) focusDay(pending.day);
  });
  return {
    ref,
    onKeyDown: (event) => {
      const target = event.target;
      if (
        !isElement(target) ||
        !target.matches(dayCellSelector) ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const isRightToLeft = direction === 'rtl';
      const from = target.getAttribute('data-date') ?? focused;
      const next = moveFocusedDay(from, { key: event.key, period, isRightToLeft, week });
      if (!next) return;
      event.preventDefault();
      if (next === focused) {
        focusDay(next);
        return;
      }
      const request = { day: next };
      pendingFocus.current = request;
      setFocused(next);
      // A move the owner accepts renders before the next task; one it declines expires then, so a
      // later change to the same date does not take focus.
      setTimeout(() => {
        if (pendingFocus.current === request) pendingFocus.current = null;
      }, 0);
    },
    onFocus: (event) => {
      const cell = isElement(event.target) ? event.target.closest(dayCellSelector) : null;
      const day = cell?.getAttribute('data-date');
      if (day && day !== focused && isInPeriod(day)) setFocused(day);
    },
  };
}
