'use client';

import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { walkTree } from '../../utils/walk-tree.js';
import { Choice, ChoiceGroup } from '../choice-group/choice-group.js';
import { DateTimeField } from '../date-time-field/date-time-field.js';
import { NumberField } from '../number-field/number-field.js';
import { TextField } from '../text-field/text-field.js';
import {
  isDateRange,
  isNumberRange,
  listFilterOptions,
  type TableColumnFilterValue,
} from './table-filters.js';
import type { TableColumn, TableRow } from './table-rows.js';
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

/** The field a column's filter type edits its value with. */
export function TableFilterField<T extends TableRow>(props: TableColumnFilterProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const { locale } = useLocale();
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
    case 'set': {
      const ticked = isTextList(value) ? [...value] : [];
      const options = listFilterOptions(
        walkTree(props.rows, props.getChildRows),
        column,
        locale,
      ).map((option) => ({
        value: option,
        label: option,
      }));
      return (
        <ChoiceGroup
          selectionMode="multiple"
          label={label}
          value={ticked}
          tracksChanges={false}
          onChange={(next) => onChange(next.map(String))}
        >
          {options.map((option) => (
            <Choice key={option.value} value={option.value}>
              {option.label}
            </Choice>
          ))}
        </ChoiceGroup>
      );
    }
    default: {
      const text = typeof value === 'string' ? value : '';
      return (
        <TextField
          label={strings.contains}
          value={text}
          tracksChanges={false}
          onChange={onChange}
        />
      );
    }
  }
}
