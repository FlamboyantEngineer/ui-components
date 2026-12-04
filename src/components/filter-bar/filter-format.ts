'use client';

import { useUiStrings } from '../../core/provider.js';
import type { UiStrings } from '../../core/strings.js';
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
  strings: UiStrings;
  locale: string;
  number: Intl.NumberFormat;
}

function formatList(values: readonly string[], field: FilterField): string {
  const labels = values.map(
    (value) => field.options?.find((option) => option.value === value)?.label ?? value,
  );
  return labels.join(', ');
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
      return isNumberRange(value)
        ? strings.filterRange(number.format(value.min ?? 0), number.format(value.max ?? 0))
        : '';
    case 'date':
      return formatDate(value, context);
    case 'date-range':
      return isDateRange(value)
        ? formatDateValue(value, 'date-range', { locale, joinRange: strings.valueRange })
        : '';
    case 'list':
      return formatList(readList(value), field);
    case 'boolean':
      return value ? strings.valueTrue : strings.valueFalse;
    case 'text':
      return String(value);
  }
}

/** Reads a condition as text, in the provider's locale and strings: `Status`, `is any of`, `Open`. */
export function useFilterConditionText(): (
  condition: FilterCondition,
  field: FilterField,
) => FilterConditionText {
  const strings = useUiStrings();
  const { locale } = useLocale();
  const number = useNumberFormatter();
  return (condition, field) => ({
    field: field.label,
    operator: strings.filterOperator(condition.operator),
    value: isFilterConditionComplete(condition, field)
      ? formatValue(condition, field, { strings, locale, number })
      : '',
  });
}

/** A condition's parts joined into one line, as a chip reads it. */
export function joinFilterConditionText({ field, operator, value }: FilterConditionText): string {
  return [field, operator, value].filter(Boolean).join(' ');
}
