'use client';

// The values the date pickers edit, read from the field's texts: the value, its bounds and the
// starting point of an empty zoned field.

import { useMemo } from 'react';
import { useToday } from '../../core/clock.js';
import { parseIsoDate, parseIsoDateTime, toZoned } from '../../primitives/index.js';
import type { DatePickerControlProps } from './date-time-pickers.js';
import { type DateValueOptions, toSingleMode } from './date-values.js';

/** A date or a date and time text as the value the date pickers edit, or `null`. */
export function toPickerValue(
  text: string | null | undefined,
  mode: 'date' | 'date-time',
  { timeZone, localZone }: DateValueOptions,
) {
  return mode === 'date' ? parseIsoDate(text) : parseIsoDateTime(text, timeZone, localZone);
}

/**
 * A zoned starting point, so an empty date-time field in a time zone types zoned values: midnight
 * of today by the provider's clock in that zone, once the clock may be read.
 */
export function usePlaceholderValue({ mode, settings }: DatePickerControlProps) {
  const zone = toSingleMode(mode) === 'date-time' ? settings.timeZone : undefined;
  const day = useToday(zone);
  return useMemo(() => {
    const date = zone ? parseIsoDate(day) : null;
    return date && zone ? toZoned(date, zone) : undefined;
  }, [zone, day]);
}

export function useBoundValues({ mode, bounds, settings }: DatePickerControlProps) {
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
