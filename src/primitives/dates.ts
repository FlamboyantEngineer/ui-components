'use client';

// Date and time fields and calendars. The date values they edit, and the functions on them, are
// server-safe and live in date-values.ts.

import { type ComponentProps, createElement, type ReactElement } from 'react';
import { DateInput as AriaDateInput } from 'react-aria-components';
import { keepOwnDescriptions } from '../utils/own-descriptions.js';
import { usePrimaryKeysRender } from '../utils/primary-action-keys.js';
import { useMergedRefs } from '../utils/use-merged-refs.js';

export {
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarMonthPicker,
  CalendarStateContext,
  CalendarYearPicker,
  DateFieldStateContext,
  DatePicker,
  DatePickerStateContext,
  DateRangePicker,
  DateRangePickerStateContext,
  DateSegment,
  RangeCalendar,
  RangeCalendarStateContext,
  TimeField,
  TimeFieldStateContext,
} from 'react-aria-components';

/**
 * React Aria's `DateInput`, which leaves a dialog's Control+Enter to the dialog (UIC-PRIMITIVES-3.6)
 * and keeps its field's description in its own tree (UIC-PORTAL-1.7).
 */
export function DateInput({ ref, ...props }: ComponentProps<typeof AriaDateInput>): ReactElement {
  const keys = usePrimaryKeysRender(props, (input) => createElement('div', input));
  return createElement(AriaDateInput, {
    ...props,
    ...keys,
    ref: useMergedRefs(keepOwnDescriptions, ref),
  });
}
