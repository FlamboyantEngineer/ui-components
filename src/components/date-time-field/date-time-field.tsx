'use client';

import { memo, useCallback, useMemo, useRef } from 'react';
import { useTimeZone } from '../../core/clock.js';
import type { OpenStateProps } from '../../core/events.js';
import type { Tone } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings, tableStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { readDateBounds } from '../../utils/date-bounds.js';
import { getDateTimeFormat } from '../../utils/intl-format.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  commitOnLeave,
  Field,
  type FieldInputProps,
  type FieldIssue,
  type FieldState,
  isFieldValueEqual,
} from '../field/field.js';
import { dateBoundIssue, errorIssue } from '../field/field-issue.js';
import type {
  DateTimeFieldCalendarHeading,
  DateTimeFieldCalendarPaging,
  DateTimeFieldVisibleMonths,
} from './calendar-grid.js';
import { createDateUnavailableCheck, useUnavailableValueCheck } from './date-states.js';
import type { DateTimeFieldPreset } from './date-time-calendar.js';
import { dateTimeFieldHooks as hooks } from './date-time-field-hooks.js';
import { DateFormInputs, useDateFieldControl } from './date-time-form.js';
import {
  DateControl,
  type DateControlSettings,
  DateRangeControl,
  TimeControl,
} from './date-time-pickers.js';
import {
  type DateBounds,
  type DateFieldValue,
  type DateRangeValue,
  type DateTimeFieldGranularity,
  type DateTimeFieldMode,
  type DateTimeFieldRangeAvailability,
  type DateValueOptions,
  findBoundIssue,
  formatDateBound,
  formatDateValue,
  isReadableValue,
  normalizeDateValue,
  toSingleMode,
} from './date-values.js';
import type { DateTimeFieldWeekday, DateTimeFieldWeekNumbers } from './week-numbers.js';

/**
 * An ISO 8601 text for a single mode (`YYYY-MM-DD`, `HH:mm`, `YYYY-MM-DDTHH:mm` or a zoned date and
 * time), a `{ start, end }` range of them for a range mode.
 */
export type DateTimeFieldValue<M extends DateTimeFieldMode = 'date'> = M extends
  'date-range' | 'date-time-range'
  ? DateRangeValue | null
  : string | null;

export interface DateTimeFieldDateState {
  /** Semantic highlight, styled by the host stylesheet. */
  tone?: Tone | undefined;
  /** Accessible explanation of the date's status. */
  description?: string | undefined;
  /** Unavailable date, shown faded. */
  isDisabled?: boolean | undefined;
  /** Unavailable appointment, shown struck through. */
  isTaken?: boolean | undefined;
}

/** Whether a date and time is written as a wall clock (`floating`) or in a time zone (`zoned`). */
export type DateTimeFieldValueKind = 'floating' | 'zoned';

export interface DateTimeFieldProps<M extends DateTimeFieldMode = 'date'>
  extends FieldInputProps<DateTimeFieldValue<M>>, OpenStateProps {
  /** `date` (the default), `time`, `date-time`, `date-range` or `date-time-range`. */
  mode?: M | undefined;
  /** The earliest value allowed, as one end of the mode's value (a date for a date range). */
  minValue?: string | undefined;
  /** The latest value allowed, as one end of the mode's value (a date for a date range). */
  maxValue?: string | undefined;
  /** The smallest part of a time the segments edit. Defaults to `minute`. */
  granularity?: DateTimeFieldGranularity | undefined;
  /**
   * The IANA time zone the field reads the clock (Today, Now) and offset or zoned texts in, and,
   * with `valueKind="zoned"`, writes its values in. Defaults to the provider's.
   */
  timeZone?: string | undefined;
  /**
   * Whether the date-time modes write `floating` values (`YYYY-MM-DDTHH:mm`, the default) or
   * `zoned` ones in `timeZone` (`…+09:00[Asia/Tokyo]`). Date and time modes are always floating.
   */
  valueKind?: DateTimeFieldValueKind | undefined;
  /** Shows the hours of a day in a 12 or 24 hour cycle, whatever the locale's. */
  hourCycle?: 12 | 24 | undefined;
  /** Leaves the time zone segment out of a zoned value. */
  hideTimeZone?: boolean | undefined;
  /**
   * Refuses a `YYYY-MM-DD` date, such as a weekend: the calendar skips it and a typed one is invalid.
   * Keep it stable while its answers hold: a new function is new rules, so the field asks again.
   */
  isDateUnavailable?: ((date: string) => boolean) | undefined;
  /**
   * Which days of a range must be available: every day (`contiguous`, the default) or only its
   * start and end (`endpoints`), so a range may span a holiday. The value stays `{ start, end }`.
   */
  rangeAvailability?: DateTimeFieldRangeAvailability | undefined;
  /** Highlights or restricts each ISO calendar date. Disabled and taken dates cannot be selected. */
  getDateState?: ((date: string) => DateTimeFieldDateState | undefined) | undefined;
  /** Named values offered beside the calendar, such as `Last 7 days`. */
  presets?: readonly DateTimeFieldPreset<NonNullable<DateTimeFieldValue<M>>>[] | undefined;
  /** How the calendar heading shows its month. Defaults to `text`; `select` jumps by month and year. */
  calendarHeading?: DateTimeFieldCalendarHeading | undefined;
  /** How many months the calendar shows side by side. Defaults to 1, and 2 for a range. */
  visibleMonths?: DateTimeFieldVisibleMonths | undefined;
  /** What the calendar's previous and next buttons move by. Defaults to `page`, every visible month. */
  calendarPaging?: DateTimeFieldCalendarPaging | undefined;
  /** The day the calendar's weeks start on. Defaults to the locale's, and to Monday for ISO weeks. */
  firstDayOfWeek?: DateTimeFieldWeekday | undefined;
  /** Shows each calendar week's number, counted by ISO 8601 (`iso`) or the locale's rule. */
  weekNumbers?: DateTimeFieldWeekNumbers | undefined;
  /** The form name of a single value, submitted as its canonical text. */
  name?: string | undefined;
  /** The form name of a range's start. */
  startName?: string | undefined;
  /** The form name of a range's end. */
  endName?: string | undefined;
}

type AnyDateTimeFieldProps = DateTimeFieldProps<DateTimeFieldMode>;

const controls = {
  date: DateControl,
  'date-time': DateControl,
  'date-range': DateRangeControl,
  'date-time-range': DateRangeControl,
  time: TimeControl,
};

/**
 * The field's own check: a value the mode cannot read, outside the bounds, or on a date
 * `isDateUnavailable` refuses, is invalid with a message naming the reason.
 */
function useDateCheck(
  props: AnyDateTimeFieldProps,
  mode: DateTimeFieldMode,
  options: DateValueOptions,
) {
  const strings = useText(commonStrings, fieldStrings, tableStrings);
  const { locale } = useLocale();
  const isUnavailable = useUnavailableValueCheck(props, mode, options);
  return (value: DateFieldValue): FieldIssue | null => {
    if (!isReadableValue(value, mode, options)) {
      return errorIssue(strings.dateUnreadable, 'badInput');
    }
    const issue = findBoundIssue(value, mode, { ...props, ...options });
    if (issue) {
      const limit = formatDateBound(issue, mode, {
        hourCycle: props.hourCycle,
        ...options,
        locale,
        joinRange: strings.valueRange,
      });
      return dateBoundIssue(issue.bound, limit, strings);
    }
    if (isUnavailable(value)) {
      return errorIssue(strings.dateUnavailable, 'customError');
    }
    return null;
  };
}

/**
 * Commits the value when the field would take it: not while a segment group is typed in part (its
 * draft issue), nor while the value is unreadable, out of bounds or on an unavailable date. A typed
 * value waits for this until Enter or leaving the field. `state` is the field's state as the pickers
 * take it, noting the draft they report.
 */
function useTypedCommit<T>(state: FieldState<T>, check: (value: T) => FieldIssue | null) {
  const hasDraft = useRef(false);
  const { setDraftIssue } = state;
  const reportDraft = useCallback(
    (issue: FieldIssue | null) => {
      hasDraft.current = issue !== null;
      setDraftIssue(issue);
    },
    [setDraftIssue],
  );
  const latest = useLatest({ state, check });
  const finish = useCallback(
    ({ isLeaving = false }: { isLeaving?: boolean } = {}) => {
      const current = latest.current;
      if (hasDraft.current || current.check(current.state.value)) return;
      if (isLeaving) commitOnLeave(current.state);
      else current.state.commit();
    },
    [latest],
  );
  return { state: { ...state, setDraftIssue: reportDraft }, finish };
}

function toSettings(
  props: AnyDateTimeFieldProps,
  options: DateValueOptions & Pick<DateControlSettings, 'isPickable'>,
  state: Pick<FieldState<unknown>, 'isRequired' | 'canClear'>,
): DateControlSettings {
  const mode = props.mode ?? 'date';
  return {
    isRequired: state.isRequired,
    canClear: state.canClear,
    ...options,
    hourCycle: props.hourCycle,
    hideTimeZone: props.hideTimeZone,
    getDateState: props.getDateState,
    isDateUnavailable: createDateUnavailableCheck(props),
    rangeAvailability: props.rangeAvailability ?? 'contiguous',
    presets: props.presets ?? [],
    calendar: {
      heading: props.calendarHeading,
      months: props.visibleMonths ?? (toSingleMode(mode) === mode ? 1 : 2),
      paging: props.calendarPaging,
      firstDayOfWeek: props.firstDayOfWeek,
      weekNumbers: props.weekNumbers,
    },
  };
}

/**
 * The bounds read by their meaning for the mode (`readDateBounds`): a day bounds a date and time
 * from its start to its end, and a date and time bounds a date by its day. Times stay as given.
 */
function useBounds({ minValue, maxValue }: DateBounds, mode: DateTimeFieldMode): DateBounds {
  const single = toSingleMode(mode);
  return useMemo(
    () =>
      single === 'time'
        ? { minValue, maxValue }
        : readDateBounds(
            { minValue, maxValue },
            single === 'date' ? 'day' : 'date-time',
            'DateTimeField',
          ),
    [single, minValue, maxValue],
  );
}

/** The calendar a locale counts its dates in when it is not the Gregorian one, such as `buddhist`. */
function getOtherCalendar(locale: string): string | undefined {
  const { calendar } = getDateTimeFormat(locale, { timeZone: 'UTC' }).resolvedOptions();
  return calendar === 'gregory' ? undefined : calendar;
}

function DateTimeFieldContent<M extends DateTimeFieldMode = 'date'>(props: DateTimeFieldProps<M>) {
  const { locale } = useLocale();
  const strings = useText(commonStrings, fieldStrings, tableStrings);
  const all = props as AnyDateTimeFieldProps;
  const mode: DateTimeFieldMode = props.mode ?? 'date';
  // Offset and zoned texts read in the field's zone, else the provider's hydration-stable one, so
  // the server and the first client render agree; the browser's applies once the clock is readable.
  const zone = useTimeZone(all.timeZone);
  const options = {
    timeZone: all.valueKind === 'zoned' ? zone : undefined,
    localZone: zone,
    granularity: all.granularity,
  };
  const bounds = useBounds(all, mode);
  const check = useDateCheck({ ...all, ...bounds }, mode, options);
  const { state, field, formValue } = useDateFieldControl<DateTimeFieldValue<M>>(props, mode, {
    ...options,
    check,
  });
  const committed = state.committedValue;
  const previous =
    state.isDirty && committed
      ? formatDateValue(committed, mode, {
          ...options,
          locale,
          hourCycle: all.hourCycle,
          joinRange: strings.valueRange,
        })
      : null;
  const Control = controls[mode];
  const calendar = mode === 'time' ? undefined : getOtherCalendar(locale);
  const normalize = (value: DateFieldValue) => normalizeDateValue(value, mode, options);
  const entry = useTypedCommit({ ...state, value: formValue }, check);
  const setNormalized = (next: DateFieldValue) => {
    const value = normalize(next);
    // A day the field holds, picked again, is no change.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- normalizing for `mode` returns the value shape that mode M gives
    if (!isFieldValueEqual(value, formValue)) state.setValue(value as DateTimeFieldValue<M>);
    return value;
  };
  const type = (typed: DateFieldValue) => {
    setNormalized(typed);
  };
  const pick = (picked: DateFieldValue) => {
    if (!check(setNormalized(picked))) state.commit();
  };
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, props: field, data: { mode, calendar } })}
      state={state}
      onLeave={() => {
        entry.finish({ isLeaving: true });
        props.onLeave?.();
      }}
    >
      {(control) => (
        <>
          <Control
            isOpen={props.isOpen}
            defaultOpen={props.defaultOpen}
            onOpenChange={props.onOpenChange}
            control={control}
            state={entry.state}
            mode={mode}
            bounds={bounds}
            settings={toSettings(
              all,
              { ...options, isPickable: (value) => !check(normalize(value)) },
              state,
            )}
            previous={previous}
            onPick={pick}
            onType={type}
            onFinish={entry.finish}
          />
          <DateFormInputs value={formValue} names={props} isDisabled={state.isDisabled} />
        </>
      )}
    </Field>
  );
}

/**
 * A field for a date, a time of day, a date and time, or a range of dates or of dates and times
 * (React Aria `DatePicker`, `TimeField` and `DateRangePicker`), with the field base's label,
 * validation, dirty state, restore, undo and menu. A value outside `minValue` and `maxValue`, or on
 * an unavailable date, stays on screen, invalid and uncommitted, until it is corrected.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const DateTimeField = /* @__PURE__ */ memo(
  DateTimeFieldContent,
) as typeof DateTimeFieldContent;

export type {
  CalendarOptions,
  DateTimeFieldCalendarHeading,
  DateTimeFieldCalendarPaging,
  DateTimeFieldVisibleMonths,
} from './calendar-grid.js';
export { CalendarBody, toCalendarProps } from './calendar-grid.js';
export { createDateUnavailableCheck } from './date-states.js';
export type { DateTimeFieldPreset } from './date-time-calendar.js';
export { DateFormInputs, useDateFieldControl } from './date-time-form.js';
export type {
  DateRangeValue,
  DateTimeFieldGranularity,
  DateTimeFieldMode,
  DateTimeFieldRangeAvailability,
} from './date-values.js';
export { formatDateValue } from './date-values.js';
export type { DateTimeFieldWeekday, DateTimeFieldWeekNumbers } from './week-numbers.js';
