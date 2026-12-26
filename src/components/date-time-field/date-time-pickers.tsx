'use client';

import { type FocusEvent, useMemo, useRef, useState } from 'react';
import { useToday } from '../../core/clock.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import {
  Calendar,
  DatePicker,
  DateRangePicker,
  type DateValue,
  formatIsoDate,
  hasIsoYear,
  parseIsoDate,
  parseIsoDateTime,
  parseIsoTime,
  RangeCalendar,
  TimeField,
  toCalendarDate,
  toCalendarDateTime,
  toZoned,
} from '../../primitives/index.js';
import { useLockedOpenState } from '../../utils/use-locked-open-state.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  type FieldControlProps,
  FieldRestorePlace,
  type FieldState,
  toAriaControlProps,
} from '../field/field.js';
import { CalendarBody, type CalendarOptions, toCalendarProps } from './calendar-grid.js';
import { DateDraftScope, useHeldDraft } from './date-draft.js';
import { type DateEntryHandlers, DateStepContext, useDateEntry } from './date-entry.js';
import { CalendarButton, DateGroup, PreviousValue } from './date-picker-group.js';
import { Segments } from './date-segments.js';
import { CalendarPopover, type DateTimeFieldPreset } from './date-time-calendar.js';
import type { DateTimeFieldDateState } from './date-time-field.js';
import { dateTimeFieldHooks as hooks } from './date-time-field-hooks.js';
import { DatePickerTime, DateRangePickerTime } from './date-time-time-picker.js';
import {
  type DateBounds,
  type DateFieldValue,
  type DateRangeValue,
  type DateTimeFieldMode,
  type DateTimeFieldRangeAvailability,
  type DateValueOptions,
  toSingleMode,
} from './date-values.js';
import { isTimeUnit, TimeStepButtons, type TimeUnit } from './time-segment-steps.js';

/** How the pickers edit and offer values, beyond the value itself. */
export interface DateControlSettings extends DateValueOptions {
  /** Shows the hours of a day in 12 or 24, whatever the locale's. */
  hourCycle?: 12 | 24 | undefined;
  /** Leaves the time zone out of a zoned value's segments. */
  hideTimeZone?: boolean | undefined;
  /** Refuses `YYYY-MM-DD` dates in the calendar and marks typed ones invalid. */
  isDateUnavailable?: ((date: string) => boolean) | undefined;
  getDateState?: ((date: string) => DateTimeFieldDateState | undefined) | undefined;
  /** Which days of a range the calendar requires to be available. */
  rangeAvailability: DateTimeFieldRangeAvailability;
  presets: readonly DateTimeFieldPreset<DateFieldValue>[];
  /** The calendar's heading, visible months and paging. */
  calendar: CalendarOptions;
  /** Whether the field would take a value, so the presets it refuses are disabled. */
  isPickable: (value: DateFieldValue) => boolean;
  /** A required field offers no Clear action. */
  isRequired: boolean;
  /** Whether Clear has a value to clear. */
  canClear: boolean;
}

/**
 * The provider's today, midnight for a mode with a time and zoned for a field in a time zone: the
 * month and day an empty field's calendar opens on, and what its empty segments step from. Nothing
 * before the clock may be read.
 */
function useTodayPlaceholder(mode: DateTimeFieldMode, { timeZone, localZone }: DateValueOptions) {
  const day = useToday(timeZone ?? localZone);
  const hasTime = mode === 'date-time' || mode === 'date-time-range';
  return useMemo(() => {
    const date = parseIsoDate(day);
    if (!date || !hasTime) return date ?? undefined;
    return timeZone ? toZoned(date, timeZone) : toCalendarDateTime(date);
  }, [day, hasTime, timeZone]);
}

/** What every picker of a date-time field receives. */
export interface DatePickerControlProps extends DateEntryHandlers {
  control: FieldControlProps;
  state: FieldState<DateFieldValue>;
  mode: DateTimeFieldMode;
  bounds: DateBounds;
  settings: DateControlSettings;
  /** The committed value as text, shown before the input while the field is dirty. */
  previous: string | null;
  isOpen?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((isOpen: boolean) => void) | undefined;
}

/** A date or a date and time text as the value the date pickers edit, or `null`. */
function toPickerValue(
  text: string | null | undefined,
  mode: 'date' | 'date-time',
  { timeZone, localZone }: DateValueOptions,
) {
  return mode === 'date' ? parseIsoDate(text) : parseIsoDateTime(text, timeZone, localZone);
}

function useBoundValues({ mode, bounds, settings }: DatePickerControlProps) {
  const single = toSingleMode(mode) === 'date' ? 'date' : 'date-time';
  const { timeZone, localZone } = settings;
  const { minValue, maxValue } = bounds;
  return useMemo(
    () => ({
      minValue: toPickerValue(minValue, single, { timeZone, localZone }),
      maxValue: toPickerValue(maxValue, single, { timeZone, localZone }),
    }),
    [single, timeZone, localZone, minValue, maxValue],
  );
}

/** The building block's unavailable-date check, asking the caller's about the calendar date. */
function toUnavailableCheck(isDateUnavailable: DateControlSettings['isDateUnavailable']) {
  if (!isDateUnavailable) return undefined;
  return (date: DateValue) => isDateUnavailable(toCalendarDate(date).toString());
}

function pickerProps({ control, settings }: DatePickerControlProps) {
  return {
    ...toAriaControlProps(control),
    className: hooks.slotClass('picker'),
    hourCycle: settings.hourCycle,
  };
}

/**
 * The props the date pickers share: open state, the time settings and unavailable dates. The
 * calendar stays closed while the field is disabled or read-only, whatever `isOpen` asks.
 */
function useDatePickerProps(props: DatePickerControlProps) {
  const { settings, mode, state } = props;
  const hasTime = toSingleMode(mode) === 'date-time';
  const { isOpen, changeOpen } = useLockedOpenState(props, state.isReadOnly || state.isDisabled);
  return {
    ...pickerProps(props),
    isOpen,
    onOpenChange: changeOpen,
    granularity: hasTime ? (settings.granularity ?? 'minute') : ('day' as const),
    hideTimeZone: settings.hideTimeZone,
    isDateUnavailable: toUnavailableCheck(settings.isDateUnavailable),
  };
}

/** A date, or a date and time, typed in segments or picked from a calendar. */
export function DateControl(props: DatePickerControlProps) {
  const { state, mode, settings, onPick } = props;
  const single = mode === 'date' ? 'date' : 'date-time';
  const text = typeof state.value === 'string' ? state.value : null;
  const { timeZone, localZone, granularity } = settings;
  const value = useMemo(
    () => toPickerValue(text, single, { timeZone, localZone }),
    [text, single, timeZone, localZone],
  );
  const held = useHeldDraft(value);
  const root = useRef<HTMLElement>(null);
  const entry = useDateEntry(root, props);
  return (
    <DatePicker<DateValue>
      {...useDatePickerProps(props)}
      {...useBoundValues(props)}
      shouldCloseOnSelect={single === 'date'}
      placeholderValue={useTodayPlaceholder(mode, settings)}
      value={held.shown}
      onChange={(next) => {
        if (held.hold(next, !next || hasIsoYear(next))) return;
        entry.change(next ? formatIsoDate(next, granularity) : null);
      }}
    >
      <DateGroup
        {...{ root, entry, state }}
        control={props.control}
        previous={props.previous}
        isHeld={held.isHeld}
      >
        <Segments />
        <CalendarButton />
      </DateGroup>
      <CalendarPopover mode={mode} settings={settings} onPick={onPick}>
        <Calendar className={hooks.slotClass('calendar')} {...toCalendarProps(settings.calendar)}>
          <CalendarBody
            getDateState={settings.getDateState}
            options={settings.calendar}
            timeZone={settings.localZone}
          />
        </Calendar>
        {single === 'date-time' ? <DatePickerTime {...props} /> : null}
      </CalendarPopover>
    </DatePicker>
  );
}

/** A range of dates, or of dates and times, typed in two segment groups or picked from a calendar. */
export function DateRangeControl(props: DatePickerControlProps) {
  const strings = useText(commonStrings);
  const { state, mode, settings, onPick } = props;
  const single = mode === 'date-range' ? 'date' : 'date-time';
  const range = typeof state.value === 'object' ? state.value : null;
  const start = range?.start;
  const end = range?.end;
  const { timeZone, localZone, granularity } = settings;
  const value = useMemo(() => {
    const first = toPickerValue(start, single, { timeZone, localZone });
    const last = toPickerValue(end, single, { timeZone, localZone });
    return first && last ? { start: first, end: last } : null;
  }, [start, end, single, timeZone, localZone]);
  const toText = (date: DateValue) => formatIsoDate(date, granularity);
  const held = useHeldDraft(value);
  const root = useRef<HTMLElement>(null);
  const entry = useDateEntry(root, props);
  return (
    <DateRangePicker<DateValue>
      {...useDatePickerProps(props)}
      {...useBoundValues(props)}
      shouldCloseOnSelect={single === 'date'}
      allowsNonContiguousRanges={settings.rangeAvailability === 'endpoints'}
      placeholderValue={useTodayPlaceholder(mode, settings)}
      value={held.shown}
      onChange={(next) => {
        if (held.hold(next, !next || (hasIsoYear(next.start) && hasIsoYear(next.end)))) return;
        const picked: DateRangeValue | null = next
          ? { start: toText(next.start), end: toText(next.end) }
          : null;
        entry.change(picked);
      }}
    >
      <DateGroup
        root={root}
        entry={entry}
        state={state}
        control={props.control}
        previous={props.previous}
        isHeld={held.isHeld}
      >
        <Segments slot="start" />
        <span {...hooks.slot('separator')} aria-hidden="true">
          {strings.rangeSeparator}
        </span>
        <Segments slot="end" />
        <CalendarButton />
      </DateGroup>
      <CalendarPopover mode={mode} settings={settings} onPick={onPick}>
        <RangeCalendar
          className={hooks.slotClass('calendar')}
          {...toCalendarProps(settings.calendar)}
        >
          <CalendarBody
            getDateState={settings.getDateState}
            options={settings.calendar}
            timeZone={settings.localZone}
          />
        </RangeCalendar>
        {single === 'date-time' ? <DateRangePickerTime {...props} /> : null}
      </CalendarPopover>
    </DateRangePicker>
  );
}

/**
 * A time of day typed in segments, or stepped by the wheel over a segment or by the later and
 * earlier buttons, which step the time segment focused last.
 */
export function TimeControl(props: DatePickerControlProps) {
  const { state, bounds, settings } = props;
  const granularity = settings.granularity ?? 'minute';
  const root = useRef<HTMLElement>(null);
  const groupRef = useMergedRefs<HTMLElement>(props.control.ref, root);
  const entry = useDateEntry(root, props);
  const text = typeof state.value === 'string' ? state.value : null;
  const value = useMemo(() => parseIsoTime(text), [text]);
  const minValue = useMemo(() => parseIsoTime(bounds.minValue), [bounds.minValue]);
  const maxValue = useMemo(() => parseIsoTime(bounds.maxValue), [bounds.maxValue]);
  const [unit, setUnit] = useState<TimeUnit>('hour');
  const followFocus = (event: FocusEvent) => {
    const type = event.target.getAttribute('data-type');
    if (isTimeUnit(type)) setUnit(type);
  };
  return (
    <TimeField
      {...pickerProps(props)}
      granularity={granularity}
      value={value}
      minValue={minValue}
      maxValue={maxValue}
      onChange={(next) => entry.change(next ? formatIsoDate(next, granularity) : null)}
    >
      <div {...hooks.slot('group')} ref={groupRef} onFocus={followFocus}>
        <PreviousValue previous={props.previous} />
        <DateDraftScope state={state} root={root}>
          <DateStepContext value={entry}>
            <Segments />
            <FieldRestorePlace />
            <TimeStepButtons unit={unit} />
          </DateStepContext>
        </DateDraftScope>
      </div>
    </TimeField>
  );
}
