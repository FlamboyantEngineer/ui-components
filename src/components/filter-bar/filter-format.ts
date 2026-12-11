'use client';

import type { NumberBounds } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import {
  commonStrings,
  contentStrings,
  fieldStrings,
  queryStrings,
} from '../../core/strings/index.js';
import type { FilterOperator } from '../../core/strings/query.js';
import { useLocale, useNumberFormatter } from '../../primitives/index.js';
import { formatDateValue } from '../date-time-field/date-time-field.js';
import {
  type FilterCondition,
  type FilterField,
  type FilterValue,
  getFilterValueKind,
  isDateRange,
  isFilterConditionComplete,
  isNumberRange,
  readList,
} from './filter-model.js';

/** A condition read as text, in its three parts. */
interface FilterConditionText {
  field: string;
  operator: string;
  /** Empty for an operator that takes no value and for a condition missing its value. */
  value: string;
}

interface FormatContext {
  strings: TextOfModules<
    [typeof commonStrings, typeof contentStrings, typeof fieldStrings, typeof queryStrings]
  >;
  locale: string;
  number: Intl.NumberFormat;
}

function formatList(
  values: readonly string[],
  field: FilterField,
  strings: TextOfModules<
    [typeof commonStrings, typeof contentStrings, typeof fieldStrings, typeof queryStrings]
  >,
): string {
  const labels = values.map(
    (value) => field.options?.find((option) => option.value === value)?.label ?? value,
  );
  return strings.itemList(labels, 'or');
}

/** A single number, or nothing when the value is not one. */
function formatNumber(value: FilterValue, number: Intl.NumberFormat) {
  return typeof value === 'number' ? number.format(value) : '';
}

/** A single date, or nothing when the value is not one. */
function formatDate(value: FilterValue, { locale, strings }: FormatContext) {
  return typeof value === 'string'
    ? formatDateValue(value, 'date', { locale, joinRange: strings.valueRange })
    : '';
}

function formatValue(condition: FilterCondition, field: FilterField, context: FormatContext) {
  const { value } = condition;
  const { strings, locale, number } = context;
  switch (getFilterValueKind(field.type, condition.operator)) {
    case 'none':
      return '';
    case 'number':
      return formatNumber(value, number);
    case 'number-range':
      return isNumberRange(value) ? formatNumberRange(value, context) : '';
    case 'date':
      return formatDate(value, context);
    case 'date-range':
      return isDateRange(value)
        ? formatDateValue(value, 'date-range', { locale, joinRange: strings.valueRange })
        : '';
    case 'list':
      return formatList(readList(value), field, strings);
    case 'boolean':
      return value ? strings.valueTrue : strings.valueFalse;
    case 'text':
      return String(value);
  }
}

/** A range with both ends reads `2 and 5`; a one-sided one reads its one end, after `toShownOperator`. */
function formatNumberRange({ min, max }: NumberBounds, { strings, number }: FormatContext) {
  if (typeof min === 'number' && typeof max === 'number') {
    return strings.filterRange(number.format(min), number.format(max));
  }
  const bound = typeof min === 'number' ? min : max;
  return typeof bound === 'number' ? number.format(bound) : '';
}

/** A one-sided range of numbers reads as the comparison it makes: `is at least 2`, `is at most 5`. */
function toShownOperator({ operator, value }: FilterCondition): FilterOperator {
  if (operator !== 'between' || !isNumberRange(value)) return operator;
  const hasMin = typeof value.min === 'number';
  if (hasMin === (typeof value.max === 'number')) return operator;
  return hasMin ? 'at-least' : 'at-most';
}

/** Reads a condition as text, in the provider's locale and strings: `Status`, `is any of`, `Open`. */
export function useFilterConditionText(): (
  condition: FilterCondition,
  field: FilterField,
) => FilterConditionText {
  const strings = useText(commonStrings, contentStrings, fieldStrings, queryStrings);
  const { locale } = useLocale();
  const number = useNumberFormatter();
  return (condition, field) => {
    const isComplete = isFilterConditionComplete(condition, field);
    return {
      field: field.label,
      operator: strings.filterOperator(
        isComplete ? toShownOperator(condition) : condition.operator,
      ),
      value: isComplete ? formatValue(condition, field, { strings, locale, number }) : '',
    };
  };
}

/** A condition's parts joined into one line, as a chip reads it. */
export function joinFilterConditionText({ field, operator, value }: FilterConditionText): string {
  return [field, operator, value].filter(Boolean).join(' ');
}
