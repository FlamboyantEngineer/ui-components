'use client';

import { useMemo } from 'react';
import { useTimeZone } from '../../core/clock.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { getDateFormatter } from '../../utils/intl-format.js';
import { isDate } from '../../utils/is-date.js';
import { walkTree } from '../../utils/walk-tree.js';
import { DateTimeField } from '../date-time-field/date-time-field.js';
import { FacetList } from '../facet-list/facet-list.js';
import { NumberField } from '../number-field/number-field.js';
import { PlainTextField } from '../text-field/text-field.js';
import {
  isDateRange,
  isNumberRange,
  listFilterOptions,
  type TableColumnFilterValue,
} from './table-filters.js';
import { getCellValue, type TableColumn, type TableRow } from './table-rows.js';
import type { TableChildRows } from './table-tree.js';

/** One column's filter: its value, where to report a new one, and the rows that list options. */
export interface TableColumnFilterProps<T extends TableRow> {
  column: TableColumn<T>;
  /** The column's accessible name. */
  label: string;
  value: TableColumnFilterValue | undefined;
  /** Reports the new value, or null to clear the filter. */
  onChange: (value: TableColumnFilterValue | null) => void;
  /** Every row given to the table, from which a `set` filter lists its values. */
  rows: readonly T[];
  /** The nested rows under a row, whose values a `set` filter lists too. */
  getChildRows?: TableChildRows<T>;
}

const noTicks: readonly string[] = [];

/** Whether a filter value is the ticked values of a `set` filter. */
function isTextList(value: TableColumnFilterValue | undefined): value is readonly string[] {
  return Array.isArray(value);
}

/** Two bounds for a `number` filter; either may stay empty. */
function NumberRangeFields<T extends TableRow>({ value, onChange }: TableColumnFilterProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const range = isNumberRange(value) ? value : {};
  const min = range.min ?? null;
  const max = range.max ?? null;
  return (
    <>
      <NumberField
        label={strings.rangeFrom}
        value={min}
        tracksChanges={false}
        onChange={(next) => onChange({ ...range, min: next })}
      />
      <NumberField
        label={strings.rangeTo}
        value={max}
        tracksChanges={false}
        onChange={(next) => onChange({ ...range, max: next })}
      />
    </>
  );
}

const calendarDay = /^\d{4}-\d{2}-\d{2}$/;

/** How many values a `set` filter lists before "show more"; above it the list has a search too. */
const setFilterLimit = 10;

/** The values of a `set` filter, a long list of them folded with the ticked ones first. */
function SetFilterField<T extends TableRow>(props: TableColumnFilterProps<T>) {
  const { locale } = useLocale();
  const { column, label, value, onChange, rows, getChildRows } = props;
  const timeZone = useTimeZone();
  // A day is a calendar date: its midnight in UTC, read back in UTC.
  const days = getDateFormatter(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const options = useMemo(() => {
    const held = Array.from(walkTree(rows, getChildRows));
    const hasDates = held.some((row) => isDate(getCellValue(row, column)));
    return listFilterOptions(held, column, { locale, timeZone }).map((option) => ({
      value: option,
      label: hasDates && calendarDay.test(option) ? days.format(new Date(option)) : option,
    }));
  }, [rows, getChildRows, column, locale, timeZone, days]);
  return (
    <FacetList
      label={label}
      options={options}
      limit={setFilterLimit}
      selectedFirst={options.length > setFilterLimit}
      value={isTextList(value) ? value : noTicks}
      onChange={onChange}
    />
  );
}

/** The field a column's filter type edits its value with. */
export function TableFilterField<T extends TableRow>(props: TableColumnFilterProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const { column, label, value, onChange } = props;
  switch (column.filter?.type) {
    case 'number':
      return <NumberRangeFields {...props} />;
    case 'date': {
      const range = isDateRange(value) ? value : null;
      return (
        <DateTimeField
          mode="date-range"
          label={label}
          value={range}
          tracksChanges={false}
          onChange={(next) => onChange(next)}
        />
      );
    }
    case 'set':
      return <SetFilterField {...props} />;
    default: {
      const text = typeof value === 'string' ? value : '';
      return (
        <PlainTextField
          label={strings.contains}
          value={text}
          tracksChanges={false}
          onChange={onChange}
        />
      );
    }
  }
}
