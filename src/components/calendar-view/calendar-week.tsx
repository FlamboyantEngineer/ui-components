'use client';

import { memo, useMemo } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings, fieldStrings, planningStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { getCollator } from '../../utils/intl-format.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { CalendarDayCell, type CalendarDayContext, findDayEvents } from './calendar-day.js';
import {
  CalendarEventButton,
  type CalendarEventContext,
  CalendarEventLanes,
  toEventKey,
} from './calendar-event.js';
import { layoutDay, layoutWeek, type PlacedEvent, type WeekSegment } from './calendar-layout.js';
import { areCalendarPropsEqual } from './calendar-memo.js';
import { calendarViewHooks as hooks } from './calendar-view-hooks.js';
import type { CalendarGrid } from './use-calendar-grid.js';

interface CalendarWeekProps {
  /** The days on show: the focused day's week, or the focused day alone in the day view. */
  days: readonly string[];
  events: readonly PlacedEvent[];
  grid: CalendarGrid;
  titleId: string;
  /** The focused day. */
  focused: string;
  timeZone: string;
  /** The least length of the ruler a timed event is drawn over, in minutes. */
  minEventMinutes: number;
  day: CalendarDayContext;
  event: CalendarEventContext;
}

interface WeekDayProps extends Pick<
  CalendarWeekProps,
  'timeZone' | 'minEventMinutes' | 'day' | 'event'
> {
  date: string;
  column: number;
  isFocused: boolean;
  /**
   * The focused day's column when a bar starting in this column covers it, else -1, so a day whose
   * bars do not change their Tab stop keeps its props.
   */
  focusedColumn: number;
  /** The bars and previews that start in this day. */
  segments: readonly WeekSegment[];
  previews: readonly WeekSegment[];
  laneCount: number;
  /** The events that cover the day, previews of dragged events included. */
  dayEvents: readonly PlacedEvent[];
}

const hours = Array.from({ length: 24 }, (_, hour) => hour);

/** The hour labels beside the time grid, decorative: each day's events read their own times. */
function WeekGutter({ day }: Pick<CalendarWeekProps, 'day'>) {
  const strings = useText(contentStrings, fieldStrings, planningStrings);
  return (
    <div aria-hidden="true" {...hooks.slot('gutter')}>
      <div {...hooks.slot('all-day')}>{strings.allDay}</div>
      <div {...hooks.slot('timed')} style={{ position: 'relative' }}>
        {hours.map((hour) => (
          <span
            key={hour}
            {...hooks.slot('hour')}
            style={{ position: 'absolute', top: `${(hour / 24) * 100}%` }}
          >
            {day.format.formatHour(hour)}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * One day of the week: its bars lane by lane in the all-day area, padded with spacers to the week's
 * lane count so the areas line up, then its timed events placed in the time grid.
 */
const WeekDay = memo(function WeekDay({
  date,
  column,
  isFocused,
  focusedColumn,
  segments,
  previews,
  laneCount,
  dayEvents,
  timeZone,
  minEventMinutes,
  day,
  event,
}: WeekDayProps) {
  // Concurrent events pack from the inline start, which is the right edge right to left.
  const inlineStart = useLocale().direction === 'rtl' ? 'right' : 'left';
  return (
    <CalendarDayCell
      day={date}
      isFocused={isFocused}
      context={day}
      events={findDayEvents(dayEvents, date)}
      isOutsideMonth={false}
      showNumber={false}
    >
      <div {...hooks.slot('all-day')} style={{ position: 'relative' }}>
        <CalendarEventLanes
          segments={segments}
          previews={previews}
          column={column}
          laneCount={laneCount}
          context={event}
          focusedColumn={focusedColumn}
          time="none"
        />
      </div>
      <div {...hooks.slot('timed')} style={{ position: 'relative' }}>
        {layoutDay(date, dayEvents, { timeZone, minMinutes: minEventMinutes }).map((block) => (
          <CalendarEventButton
            key={toEventKey(block.placed)}
            placed={block.placed}
            context={event}
            isTabbable={isFocused}
            time="range"
            placement="block"
            continuesBefore={block.continuesBefore}
            continuesAfter={block.continuesAfter}
            style={{
              position: 'absolute',
              top: `${block.top}%`,
              height: `${block.height}%`,
              [inlineStart]: `${block.left}%`,
              width: `${block.width}%`,
            }}
          />
        ))}
      </div>
    </CalendarDayCell>
  );
}, areCalendarPropsEqual);

/** The focused column when a bar that starts in `column` covers it, else -1. */
function readBarFocus(segments: readonly WeekSegment[], focusedColumn: number) {
  const covers = segments.some(
    (segment) => segment.column <= focusedColumn && focusedColumn < segment.column + segment.span,
  );
  return covers ? focusedColumn : -1;
}

/**
 * The week or day view: day headers, then the days on show (the focused day's week, or the focused
 * day alone) with all-day bars and a time grid.
 */
export function CalendarWeek({ grid, titleId, days, focused, ...rest }: CalendarWeekProps) {
  const { ref, onKeyDown, onFocus } = grid;
  const { events, timeZone, minEventMinutes, day, event } = rest;
  const titles = getCollator(useLocale().locale);
  const { segments, laneCount, previews } = useMemo(
    () => layoutWeek(days, events, { spansOnly: true, titles }),
    [days, events, titles],
  );
  const focusedColumn = days.indexOf(focused);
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
        <div aria-hidden="true" {...hooks.slot('gutter')} />
        {days.map((date) => {
          const isToday = date === day.today;
          return (
            <div key={date} role="columnheader" {...hooks.slot('weekday', { today: isToday })}>
              <span aria-hidden="true">
                {day.format.formatWeekday(date).short}{' '}
                <span {...hooks.slot('day-number')}>{day.format.formatDayNumber(date)}</span>
              </span>
              <VisuallyHidden as="span">{day.format.formatDay(date)}</VisuallyHidden>
            </div>
          );
        })}
      </div>
      <div role="row" {...hooks.slot('week')}>
        <WeekGutter day={day} />
        {days.map((date, column) => {
          const starting = segments.filter((segment) => segment.column === column);
          return (
            <WeekDay
              key={date}
              date={date}
              column={column}
              isFocused={column === focusedColumn}
              focusedColumn={readBarFocus(starting, focusedColumn)}
              segments={starting}
              previews={previews.filter((segment) => segment.column === column)}
              laneCount={laneCount}
              dayEvents={events.filter(
                (placed) => placed.startDay <= date && placed.endDay >= date,
              )}
              timeZone={timeZone}
              minEventMinutes={minEventMinutes}
              day={day}
              event={event}
            />
          );
        })}
      </div>
    </div>
  );
}
