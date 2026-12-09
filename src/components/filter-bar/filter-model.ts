// The filter model shared by the filter bar and the condition builder: fields, operators, values.

import type { NumberBounds } from '../../core/props.js';
import type { FilterOperator } from '../../core/strings/query.js';
import { parseIsoDate } from '../../primitives/date-values.js';
import type { DateRangeValue } from '../date-time-field/date-time-field.js';

/** The kind of value a field holds, which sets its operators and its value control. */
export type FilterFieldType = 'text' | 'number' | 'date' | 'choice' | 'person' | 'boolean';

/** One value a `choice` or `person` field offers. */
export interface FilterOption {
  /** The stored value. */
  value: string;
  /** The visible text, also the person's name. */
  label: string;
  /** A secondary line, such as a person's role. */
  description?: string | undefined;
  /** A person's picture URL. */
  src?: string | undefined;
}

/** A field records can be filtered by. */
export interface FilterField {
  id: string;
  label: string;
  type: FilterFieldType;
  /** The operators offered, in order. Defaults to every operator of the type. */
  operators?: readonly FilterOperator[] | undefined;
  /** The values a `choice` or `person` field offers. */
  options?: readonly FilterOption[] | undefined;
}

/**
 * A condition's value: text, a number, a `YYYY-MM-DD` date, a boolean, a list of option values, a
 * range of numbers or dates, or `null` for an operator that takes none.
 */
export type FilterValue =
  string | number | boolean | readonly string[] | NumberBounds | DateRangeValue | null;

/** One condition on one field, as plain data. */
export interface FilterCondition {
  /** The field's `id`. */
  field: string;
  operator: FilterOperator;
  value: FilterValue;
}

/** The shape of value an operator takes on a field type. */
type FilterValueKind =
  'none' | 'text' | 'number' | 'number-range' | 'date' | 'date-range' | 'list' | 'boolean';

const defaultOperators: Readonly<Record<FilterFieldType, readonly FilterOperator[]>> = {
  text: ['contains', 'not-contains', 'equals', 'not-equals', 'starts-with', 'empty', 'not-empty'],
  number: [
    'equals',
    'not-equals',
    'less-than',
    'at-most',
    'greater-than',
    'at-least',
    'between',
    'empty',
    'not-empty',
  ],
  date: ['equals', 'before', 'after', 'between', 'empty', 'not-empty'],
  choice: ['any-of', 'none-of', 'empty', 'not-empty'],
  person: ['any-of', 'none-of', 'empty', 'not-empty'],
  boolean: ['equals'],
};

/** The operators a field offers, in order. */
export function getFilterOperators(field: FilterField): readonly FilterOperator[] {
  return field.operators ?? defaultOperators[field.type];
}

/** The shape of value `operator` takes on a field of `type`. */
export function getFilterValueKind(
  type: FilterFieldType,
  operator: FilterOperator,
): FilterValueKind {
  if (operator === 'empty' || operator === 'not-empty') return 'none';
  if (type === 'choice' || type === 'person') return 'list';
  if (type === 'boolean') return 'boolean';
  if (type === 'number') return operator === 'between' ? 'number-range' : 'number';
  if (type === 'date') return operator === 'between' ? 'date-range' : 'date';
  return 'text';
}

/** A fresh empty value of a kind: each call returns its own range or list, never a shared one. */
function createEmptyValue(kind: FilterValueKind): FilterValue {
  switch (kind) {
    case 'text':
      return '';
    case 'number-range':
      return { min: null, max: null };
    case 'list':
      return [];
    case 'boolean':
      return true;
    default:
      return null;
  }
}

/** A new condition on `field`: its first operator and that operator's empty value. */
export function createFilterCondition(field: FilterField): FilterCondition {
  const operator = getFilterOperators(field)[0] ?? 'equals';
  return {
    field: field.id,
    operator,
    value: createEmptyValue(getFilterValueKind(field.type, operator)),
  };
}

/** `condition` with another operator, keeping its value when the new operator takes the same shape. */
export function changeFilterOperator(
  condition: FilterCondition,
  field: FilterField,
  operator: FilterOperator,
): FilterCondition {
  const kind = getFilterValueKind(field.type, operator);
  const isSameKind = kind === getFilterValueKind(field.type, condition.operator);
  return { ...condition, operator, value: isSameKind ? condition.value : createEmptyValue(kind) };
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Whether a value is a range of numbers. */
export function isNumberRange(value: FilterValue): value is NumberBounds {
  return typeof value === 'object' && value !== null && ('min' in value || 'max' in value);
}

/** Whether a value is a range of dates. */
export function isDateRange(value: FilterValue): value is DateRangeValue {
  return typeof value === 'object' && value !== null && 'start' in value && 'end' in value;
}

/** Whether a value is a real `YYYY-MM-DD` day, not any other text. */
function isDay(value: unknown): value is string {
  return typeof value === 'string' && parseIsoDate(value) !== null;
}

function isCompleteNumberRange(value: FilterValue): boolean {
  if (!isNumberRange(value)) return false;
  const { min, max } = value;
  if (min === null || min === undefined) return Number.isFinite(max);
  if (max === null || max === undefined) return Number.isFinite(min);
  return Number.isFinite(min) && Number.isFinite(max) && min <= max;
}

const completeValueTests: Readonly<Record<FilterValueKind, (value: FilterValue) => boolean>> = {
  none: () => true,
  text: (value) => typeof value === 'string' && value.trim() !== '',
  number: isNumber,
  'number-range': isCompleteNumberRange,
  date: isDay,
  'date-range': (value) =>
    isDateRange(value) && isDay(value.start) && isDay(value.end) && value.start <= value.end,
  list: (value) => Array.isArray(value) && value.length > 0,
  boolean: (value) => typeof value === 'boolean',
};

/**
 * Whether a condition has every value its operator needs, so that it filters. An operator the field
 * no longer offers leaves the condition incomplete until another is chosen.
 */
export function isFilterConditionComplete(condition: FilterCondition, field: FilterField): boolean {
  if (!getFilterOperators(field).includes(condition.operator)) return false;
  return completeValueTests[getFilterValueKind(field.type, condition.operator)](condition.value);
}

/** The values of a list condition, or none when it holds another shape. */
export function readList(value: FilterValue): readonly string[] {
  return typeof value === 'object' && value !== null && 'length' in value ? value : [];
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- this is the boundary reader: it checks an unchecked value and returns a typed one.
const readNumber = (value: unknown) => (isNumber(value) ? value : null);

const valueReaders: Readonly<Record<FilterValueKind, (value: FilterValue) => FilterValue>> = {
  none: () => null,
  text: (value) => (typeof value === 'string' ? value : ''),
  number: readNumber,
  'number-range': (value) =>
    isNumberRange(value)
      ? { min: readNumber(value.min), max: readNumber(value.max) }
      : createEmptyValue('number-range'),
  date: (value) => (typeof value === 'string' && value !== '' ? value : null),
  'date-range': (value) => (isDateRange(value) ? value : null),
  list: (value) =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [],
  boolean: (value) => (typeof value === 'boolean' ? value : null),
};

/**
 * A condition's value in the shape its operator takes on `field`, for an editor to show: a value of
 * another shape, such as `null` for a list, a saved value from an older shape or a value kept after
 * the field's type changed, reads as that shape's empty value (a boolean as `null`, unanswered).
 * The condition itself keeps its value, incomplete, until an edit replaces it.
 */
export function readFilterValue(condition: FilterCondition, field: FilterField): FilterValue {
  return valueReaders[getFilterValueKind(field.type, condition.operator)](condition.value);
}
