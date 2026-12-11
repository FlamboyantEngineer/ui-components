'use client';

import { useRef } from 'react';
import { FilterGlyph } from '../../core/glyphs.js';
import type { NumberBounds } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import {
  CheckboxContext,
  CheckboxFieldContext,
  DialogTrigger,
  Provider,
  useLocale,
} from '../../primitives/index.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { walkTree } from '../../utils/walk-tree.js';
import { Button } from '../button/button.js';
import { Choice, ChoiceGroup } from '../choice-group/choice-group.js';
import { type DateRangeValue, DateTimeField } from '../date-time-field/date-time-field.js';
import { Dialog } from '../dialog/dialog.js';
import { NumberField } from '../number-field/number-field.js';
import { TextField } from '../text-field/text-field.js';
import { listFilterOptions, type TableColumnFilterValue } from './table-filters.js';
import { tableHooks as hooks } from './table-hooks.js';
import type { TableColumn, TableRow } from './table-rows.js';
import type { TableChildRows } from './table-tree.js';

/** One column's filter: its value, where to report a new one, and the rows that list options. */
interface TableColumnFilterProps<T extends TableRow> {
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

function isRange(
  value: TableColumnFilterValue | undefined,
): value is NumberBounds | DateRangeValue {
  return typeof value === 'object' && !Array.isArray(value);
}

/** Whether a filter value is the ticked values of a `set` filter. */
function isTextList(value: TableColumnFilterValue | undefined): value is readonly string[] {
  return Array.isArray(value);
}

function toRange(value: TableColumnFilterValue | undefined): NumberBounds {
  return isRange(value) && !('start' in value) ? value : {};
}

function toDateRange(value: TableColumnFilterValue | undefined): DateRangeValue | null {
  return isRange(value) && 'start' in value ? value : null;
}

/** Two bounds for a `number` filter; either may stay empty. */
function NumberRangeFields<T extends TableRow>({ value, onChange }: TableColumnFilterProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const range = toRange(value);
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
function TableFilterField<T extends TableRow>(props: TableColumnFilterProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const { locale } = useLocale();
  const { column, label, value, onChange } = props;
  switch (column.filter?.type) {
    case 'number':
      return <NumberRangeFields {...props} />;
    case 'date': {
      const range = toDateRange(value);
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
        walkTree(props.rows, (row) => props.getChildRows?.(row) ?? undefined),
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

/**
 * Keeps focus on a header's filter button once its dialog has returned focus there: the grid
 * takes that focus for the header cell around the button, which is one step before it (so Enter
 * would sort). The grid's move is answered once, within two frames of the dialog closing; any
 * other focus move ends the watch.
 */
function keepFocusOnButton(button: HTMLElement | null) {
  const cell = button?.closest('[role="columnheader"]');
  if (!button || !cell) return;
  const view = getOwnerWindow(button);
  let frame = 0;
  const stop = () => {
    view.cancelAnimationFrame(frame);
    view.document.removeEventListener('focusin', onFocusIn, true);
  };
  function onFocusIn(event: FocusEvent) {
    if (event.target === button) return;
    stop();
    if (event.target === cell) button?.focus();
  }
  view.document.addEventListener('focusin', onFocusIn, true);
  frame = view.requestAnimationFrame(() => {
    frame = view.requestAnimationFrame(stop);
  });
}

/**
 * A column header's filter button, which opens a popover holding the field of the column's filter
 * type and a button that clears it. The rows follow each change as it is made.
 */
export function TableColumnFilter<T extends TableRow>(props: TableColumnFilterProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const title = strings.filterLabel(props.label);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <DialogTrigger
      onOpenChange={(isOpen) => {
        if (!isOpen) keepFocusOnButton(buttonRef.current);
      }}
    >
      <Button
        ref={buttonRef}
        icon={FilterGlyph}
        label={title}
        size="xs"
        excludeFromTabOrder
        className={hooks.slotClass('column-filter')}
      />
      <Dialog
        title={title}
        placement="bottom start"
        size="sm"
        className={hooks.slotClass('column-filter-dialog')}
        actions={
          <Button variant="ghost" size="sm" onPress={() => props.onChange(null)}>
            {strings.clearFilter}
          </Button>
        }
      >
        {/* The header row slots its select-all checkbox; checkboxes in the dialog are free. */}
        <Provider
          values={[
            [CheckboxContext, null],
            [CheckboxFieldContext, null],
          ]}
        >
          <TableFilterField {...props} />
        </Provider>
      </Dialog>
    </DialogTrigger>
  );
}
