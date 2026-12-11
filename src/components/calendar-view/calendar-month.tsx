'use client';

import { memo, useMemo } from 'react';
import { useLocale } from '../../primitives/index.js';
import { findMaximum } from '../../utils/find-maximum.js';
import { getCollator } from '../../utils/intl-format.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { CalendarDayCell, type CalendarDayContext, findDayEvents } from './calendar-day.js';
import { getMonthStart, getMonthWeeks, isSameMonth } from './calendar-days.js';
import {
  type CalendarEventContext,
  CalendarEventLanes,
  CalendarMoreEvents,
} from './calendar-event.js';
import {
  countVisibleLanes,
  findColumnSegments,
  layoutWeek,
  type PlacedEvent,
  type WeekSegment,
} from './calendar-layout.js';
import { areCalendarPropsEqual } from './calendar-memo.js';
import { calendarViewHooks as hooks } from './calendar-view-hooks.js';
import type { CalendarGrid } from './use-calendar-grid.js';

interface CalendarMonthProps {
  events: readonly PlacedEvent[];
  grid: CalendarGrid;
  titleId: string;
  /** The focused day, whose month is on show. */
  focused: string;
  /** The most rows of events a day shows, the `+n more` button included. */
  maxEvents: number;
  day: CalendarDayContext;
  event: CalendarEventContext;
}

interface MonthDayProps {
  date: string;
  column: number;
  isFocused: boolean;
  isOutsideMonth: boolean;
  /**
   * The focused day's column in this week when a bar starting in this column covers it, else -1,
   * so a day whose bars do not change their Tab stop keeps its props.
   */
  focusedColumn: number;
  /** The week's bars that cover this day. */
  covering: readonly WeekSegment[];
  /** The previews of dragged bars that start in this day. */
  previews: readonly WeekSegment[];
  visibleLanes: number;
  /** The events that cover the day, for `renderDay`. */
  dayEvents: readonly PlacedEvent[];
  day: CalendarDayContext;
  event: CalendarEventContext;
}

/** One day of the month: its bars lane by lane, spacers where a lane is taken or empty, then `+n more`. */
const MonthDay = memo(function MonthDay(props: MonthDayProps) {
  const { date, column, isFocused, isOutsideMonth, focusedColumn, covering, previews } = props;
  const { visibleLanes, dayEvents, day, event } = props;
  const shown = covering.filter((segment) => segment.lane < visibleLanes);
  const laneCount = findMaximum(shown, (segment) => segment.lane + 1, 0);
  return (
    <CalendarDayCell
      day={date}
      isFocused={isFocused}
      context={day}
      events={dayEvents}
      isOutsideMonth={isOutsideMonth}
      showNumber
    >
      <div {...hooks.slot('events')} style={{ position: 'relative' }}>
        <CalendarEventLanes
          segments={shown}
          previews={previews}
          column={column}
          laneCount={laneCount}
          context={event}
          focusedColumn={focusedColumn}
          time="start"
        />
        {covering.length > shown.length ? (
          <CalendarMoreEvents
            events={covering.map((segment) => segment.placed)}
            hidden={covering.length - shown.length}
            dayLabel={day.format.formatDay(date)}
            isTabbable={isFocused}
            context={event}
          />
        ) : null}
      </div>
    </CalendarDayCell>
  );
}, areCalendarPropsEqual);

/** The focused column when a bar that starts in `column` covers it, else -1. */
function readBarFocus(covering: readonly WeekSegment[], column: number, focusedColumn: number) {
  const covers = covering.some(
    (segment) =>
      segment.column === column &&
      segment.column <= focusedColumn &&
      focusedColumn < segment.column + segment.span,
  );
  return covers ? focusedColumn : -1;
}

interface MonthWeekProps extends Pick<
  CalendarMonthProps,
  'events' | 'maxEvents' | 'day' | 'event'
> {
  days: readonly string[];
  /** The first day of the month on show, which tells the days of other months. */
  month: string;
  /** The focused day's column in this week, or -1. */
  focusedColumn: number;
}

/** One week row of the month, its events packed into lanes across its days. */
const MonthWeek = memo(function MonthWeek(props: MonthWeekProps) {
  const { days, events, month, focusedColumn, maxEvents, day, event } = props;
  const titles = getCollator(useLocale().locale);
  const { segments, previews } = useMemo(
    () => layoutWeek(days, events, { spansOnly: false, titles }),
    [days, events, titles],
  );
  const visibleLanes = countVisibleLanes(segments, maxEvents);
  return (
    <div role="row" {...hooks.slot('week')}>
      {days.map((date, column) => {
        const covering = findColumnSegments(segments, column);
        return (
          <MonthDay
            key={date}
            date={date}
            column={column}
            isFocused={column === focusedColumn}
            isOutsideMonth={!isSameMonth(date, month, day.week.calendar)}
            focusedColumn={readBarFocus(covering, column, focusedColumn)}
            covering={covering}
            previews={previews.filter((segment) => segment.column === column)}
            visibleLanes={visibleLanes}
            dayEvents={findDayEvents(events, date)}
            day={day}
            event={event}
          />
        );
      })}
    </div>
  );
});

/** The month view: weekday headers, then one row per week of the focused day's month. */
export function CalendarMonth({ grid, titleId, focused, ...rest }: CalendarMonthProps) {
  const { ref, onKeyDown, onFocus } = grid;
  const month = getMonthStart(focused, rest.day.week.calendar);
  const weeks = useMemo(() => getMonthWeeks(month, rest.day.week), [month, rest.day.week]);
  return (
    <div
      ref={ref}
      role="grid"
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      {...hooks.slot('grid')}
    >
      <div role="row" {...hooks.slot('weekdays')}>
        {(weeks[0] ?? []).map((date) => {
          const names = rest.day.format.formatWeekday(date);
          return (
            <div key={date} role="columnheader" {...hooks.slot('weekday')}>
              <span aria-hidden="true">{names.short}</span>
              <VisuallyHidden as="span">{names.long}</VisuallyHidden>
            </div>
          );
        })}
      </div>
      {weeks.map((days) => (
        <MonthWeek
          key={days[0]}
          days={days}
          month={month}
          focusedColumn={days.indexOf(focused)}
          {...rest}
        />
      ))}
    </div>
  );
}
