'use client';

import { useContext } from 'react';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import {
  DatePickerStateContext,
  DateRangePickerStateContext,
  type DateValue,
  fromDate,
  Time,
  toCalendarDate,
} from '../../primitives/index.js';
import { dateTimeFieldHooks as hooks } from './date-time-field-hooks.js';
import type { DatePickerControlProps } from './date-time-pickers.js';
import { TimeColumns } from './time-columns.js';
import { type TimeParts, wholeDay } from './time-columns-model.js';
import { resolveTimeDay } from './time-day.js';

/** A time, or the time of a date and time, as the columns read it. */
function toTimeParts(value: Partial<TimeParts> | null | undefined): TimeParts | null {
  if (!value || value.hour === undefined) return null;
  return { hour: value.hour, minute: value.minute ?? 0, second: value.second ?? 0 };
}

type PickerTimeProps = Pick<DatePickerControlProps, 'settings' | 'bounds'>;

/** Keep the picker’s date objects local to the control. The column model uses native instants. */
function pickerDay(date: DateValue | null | undefined, { bounds, settings }: PickerTimeProps) {
  const day = date
    ? resolveTimeDay(
        {
          midnight: toCalendarDate(date).toDate('UTC'),
          offset: 'offset' in date ? date.offset : undefined,
        },
        bounds,
        settings,
      )
    : undefined;
  return {
    bounds: day?.bounds ?? wholeDay,
    toTime(parts: TimeParts) {
      const instant = settings.timeZone && day?.instantAt(parts);
      return settings.timeZone && instant
        ? fromDate(instant, settings.timeZone)
        : new Time(parts.hour, parts.minute, parts.second);
    },
  };
}

/** The time columns under a date and time's calendar, editing the picker's time. */
export function DatePickerTime(props: PickerTimeProps) {
  const { settings } = props;
  const strings = useText(fieldStrings);
  const state = useContext(DatePickerStateContext);
  if (!state) return null;
  const day = pickerDay(state.dateValue, props);
  return (
    <TimeColumns
      label={strings.timeOfDay}
      value={toTimeParts(state.timeValue)}
      onChange={(parts) => state.setTimeValue(day.toTime(parts))}
      granularity={settings.granularity ?? 'minute'}
      hourCycle={settings.hourCycle}
      bounds={day.bounds}
    />
  );
}

/** The start and end time columns under a range of dates and times' calendar. */
export function DateRangePickerTime(props: PickerTimeProps) {
  const { settings } = props;
  const strings = useText(fieldStrings);
  const state = useContext(DateRangePickerStateContext);
  if (!state) return null;
  const start = pickerDay(state.dateRange?.start, props);
  const end = pickerDay(state.dateRange?.end, props);
  const shared = {
    granularity: settings.granularity ?? 'minute',
    hourCycle: settings.hourCycle,
  } as const;
  return (
    <div {...hooks.slot('time-range')}>
      <TimeColumns
        {...shared}
        label={strings.startTime}
        value={toTimeParts(state.timeRange?.start)}
        onChange={(parts) => state.setTime('start', start.toTime(parts))}
        bounds={start.bounds}
      />
      <TimeColumns
        {...shared}
        label={strings.endTime}
        value={toTimeParts(state.timeRange?.end)}
        onChange={(parts) => state.setTime('end', end.toTime(parts))}
        bounds={end.bounds}
      />
    </div>
  );
}
