'use client';

import { type RefObject, useContext, useEffect, useId, useRef } from 'react';
import { useToday } from '../../core/clock.js';
import { ChevronLeftGlyph, ChevronRightGlyph } from '../../core/glyphs.js';
import { dataAttributes } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import {
  CalendarCell,
  type CalendarDate,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarStateContext,
  Heading,
  useLocale,
} from '../../primitives/index.js';
import { readCountProp } from '../../utils/number-props.js';
import { Button } from '../button/button.js';
import { readTodayProps } from './calendar-today.js';
import { MonthCaption, WeekHead, WeekRows } from './calendar-weeks.js';
import { CalendarHeadingSelects } from './date-time-calendar-heading.js';
import type { DateTimeFieldDateState } from './date-time-field.js';
import { dateTimeFieldHooks as hooks } from './date-time-field-hooks.js';
import type { DateTimeFieldWeekday, DateTimeFieldWeekNumbers } from './week-numbers.js';

/** How the calendar heading shows its month: as text, or as month and year selects. */
export type DateTimeFieldCalendarHeading = 'text' | 'select';

/** How many months the calendar shows side by side. */
export type DateTimeFieldVisibleMonths = 1 | 2 | 3;

/** What the calendar's previous and next buttons move by: every visible month, or one month. */
export type DateTimeFieldCalendarPaging = 'page' | 'month';

/** How a calendar lays out its months. Each option has a default, so `{}` is one month. */
export interface CalendarOptions {
  /** Defaults to `text`. */
  heading?: DateTimeFieldCalendarHeading | undefined;
  /** Defaults to 1. */
  months?: DateTimeFieldVisibleMonths | undefined;
  /** Defaults to `page`. */
  paging?: DateTimeFieldCalendarPaging | undefined;
  /** Defaults to the locale's, and to Monday for ISO week numbers. */
  firstDayOfWeek?: DateTimeFieldWeekday | undefined;
  /** Shows a week number before each week, by this rule. */
  weekNumbers?: DateTimeFieldWeekNumbers | undefined;
}

interface CalendarBodyProps {
  options?: CalendarOptions | undefined;
  getDateState?: ((date: string) => DateTimeFieldDateState | undefined) | undefined;
  /** The field's time zone, in which the provider's clock gives today. Defaults to the provider's. */
  timeZone?: string | undefined;
}

/** The months shown side by side: a whole number from 1 to 3, else 1. */
function readVisibleMonths(months: number | undefined): number {
  return readCountProp(months, { min: 1, max: 3, fallback: 1 }, 'visibleMonths');
}

/**
 * The props a calendar or range calendar takes for the options: its visible months, paging and
 * first day of the week.
 */
export function toCalendarProps({
  months,
  paging = 'page',
  firstDayOfWeek,
  weekNumbers,
}: CalendarOptions) {
  return {
    visibleDuration: { months: readVisibleMonths(months) },
    pageBehavior: paging === 'month' ? ('single' as const) : ('visible' as const),
    firstDayOfWeek: firstDayOfWeek ?? (weekNumbers === 'iso' ? ('mon' as const) : undefined),
  };
}

/**
 * Whether `date` is in the set of a disabled calendar, whose state calls no day selected (React
 * Stately 3.51). Its cell, which React Aria draws, says so to assistive technology too.
 */
function useChosenWhileDisabled(date: CalendarDate, dayRef: RefObject<HTMLElement | null>) {
  const state = useContext(CalendarStateContext);
  const dates = state?.isDisabled && Array.isArray(state.value) ? state.value : [];
  const isChosen = dates.some((chosen: CalendarDate) => chosen.compare(date) === 0);
  useEffect(() => {
    const cell = isChosen ? dayRef.current?.closest('[role="gridcell"]') : null;
    cell?.setAttribute('aria-selected', 'true');
    return () => cell?.removeAttribute('aria-selected');
  }, [isChosen, dayRef]);
  return isChosen;
}

function DateCell({
  date,
  isToday,
  state,
}: {
  date: CalendarDate;
  isToday: boolean;
  state: DateTimeFieldDateState | undefined;
}) {
  const id = useId();
  const dayRef = useRef<HTMLTableCellElement>(null);
  const isChosen = useChosenWhileDisabled(date, dayRef);
  const { locale } = useLocale();
  const { today: word } = useText(fieldStrings);
  return (
    <CalendarCell
      ref={dayRef}
      date={date}
      {...hooks.slot('calendar-cell', { tone: state?.tone, taken: state?.isTaken })}
      render={(props) => (
        <div
          {...props}
          {...readTodayProps(props, { date, isToday, locale, word })}
          {...(isChosen ? dataAttributes({ selected: true }) : {})}
          aria-describedby={
            [props['aria-describedby'], state?.description ? id : undefined]
              .filter(Boolean)
              .join(' ') || undefined
          }
        />
      )}
    >
      {({ formattedDate }) => (
        <>
          {formattedDate}
          {state?.description ? (
            <span id={id} hidden>
              {state.description}
            </span>
          ) : null}
        </>
      )}
    </CalendarCell>
  );
}

function CalendarHeader({ heading }: { heading: DateTimeFieldCalendarHeading }) {
  const strings = useText(commonStrings);
  // Previous sits at the inline start and points there; right to left that is the right edge.
  const isRtl = useLocale().direction === 'rtl';
  return (
    // The month navigation is no page banner, wherever the calendar is drawn.
    <header {...hooks.slot('calendar-header')} role="none">
      <Button
        slot="previous"
        icon={isRtl ? ChevronRightGlyph : ChevronLeftGlyph}
        label={strings.previous}
        size="sm"
        className={hooks.slotClass('calendar-nav')}
      />
      {heading === 'select' ? (
        <CalendarHeadingSelects />
      ) : (
        <Heading className={hooks.slotClass('calendar-heading')} />
      )}
      <Button
        slot="next"
        icon={isRtl ? ChevronLeftGlyph : ChevronRightGlyph}
        label={strings.next}
        size="sm"
        className={hooks.slotClass('calendar-nav')}
      />
    </header>
  );
}

/**
 * The heading (text or selects) with month navigation, and one grid per visible month, each
 * captioned with its month when several show and with a week number before each week on request.
 */
export function CalendarBody({ options = {}, getDateState, timeZone }: CalendarBodyProps) {
  const today = useToday(timeZone);
  const { heading = 'text', weekNumbers } = options;
  const months = readVisibleMonths(options.months);
  return (
    <>
      <CalendarHeader heading={heading} />
      <div {...hooks.slot('calendar-months')}>
        {Array.from({ length: months }, (_, offset) => (
          <CalendarGrid
            key={offset}
            className={hooks.slotClass('calendar-grid')}
            offset={offset > 0 ? { months: offset } : undefined}
          >
            <MonthCaption offset={offset} months={months} />
            <CalendarGridHeader
              className={hooks.slotClass('calendar-head')}
              render={weekNumbers ? (props) => <WeekHead {...props} /> : undefined}
            >
              {(day) => (
                <CalendarHeaderCell className={hooks.slotClass('calendar-weekday')}>
                  {day}
                </CalendarHeaderCell>
              )}
            </CalendarGridHeader>
            <CalendarGridBody
              className={hooks.slotClass('calendar-body')}
              render={
                weekNumbers
                  ? (props) => <WeekRows {...props} offset={offset} rule={weekNumbers} />
                  : undefined
              }
            >
              {(date) => (
                <DateCell
                  date={date}
                  isToday={date.toString() === today}
                  state={getDateState?.(date.toString())}
                />
              )}
            </CalendarGridBody>
          </CalendarGrid>
        ))}
      </div>
    </>
  );
}
