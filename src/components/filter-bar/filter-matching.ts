// Tests records against filter conditions, so a host filters its own data the way the bar reads.

import {
  fromDate,
  parseIsoDate,
  parseIsoDateTime,
  toCalendarDate,
} from '../../primitives/index.js';
import { isDate } from '../../utils/is-date.js';
import { toLocalDay } from '../../utils/local-day.js';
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

/** A record's value for one field: a scalar, a date, a list of values or nothing. */
export type FilterRecordValue =
  string | number | boolean | Date | readonly (string | number)[] | null | undefined;

/** Reads a record's value for a field. */
export type FilterValueGetter<T> = (record: T, fieldId: string) => FilterRecordValue;

type Scalar = string | number | boolean | Date;

/** How records are read: `timeZone` is where an instant falls on a day; the local zone without. */
export interface FilterMatchOptions {
  /** The provider's zone (`useTimeZone()`) reads days as the controls show them. */
  timeZone?: string | undefined;
}

function isEmptyRecordValue(value: FilterRecordValue): boolean {
  if (value === null || value === undefined || value === '') return true;
  return Array.isArray(value) && value.length === 0;
}

function isList(value: FilterRecordValue): value is readonly (string | number)[] {
  return Array.isArray(value);
}

function toScalars(value: FilterRecordValue): readonly Scalar[] {
  if (value === null || value === undefined) return [];
  return isList(value) ? value : [value];
}

/** A calendar date as `YYYY-MM-DD` in years 1 to 9999 (AD), else no day. */
function toDayText(date: ReturnType<typeof toCalendarDate>): string | null {
  return date.era === 'AD' && date.year <= 9999 ? date.toString() : null;
}

/** A date's day in `timeZone`, or in local time without one. */
function toZonedDay(date: Date, timeZone: string | undefined): string | null {
  if (!timeZone) return toLocalDay(date);
  if (Number.isNaN(date.getTime())) return null;
  return toDayText(toCalendarDate(fromDate(new Date(date.getTime()), timeZone)));
}

/**
 * A record value's day as `YYYY-MM-DD`, in years 1 to 9999: a date's day in `timeZone`; a text's
 * written day, unless it is a date and time with an offset or a zone, whose instant falls on its
 * day in `timeZone` as a date's does. Invalid dates and years outside that range have no day.
 */
function toDay(value: Scalar, timeZone: string | undefined): string | null {
  if (isDate(value)) return toZonedDay(value, timeZone);
  if (typeof value !== 'string') return null;
  const day = value.slice(0, 10);
  if (!parseIsoDate(day)) return null;
  if (value.length === 10) return day;
  const instant = parseIsoDateTime(value, undefined, timeZone);
  return instant ? toDayText(toCalendarDate(instant)) : day;
}

const marks = /\p{M}/gu;

/**
 * A text folded for comparison without case or accents, the same in every locale: decomposed (NFD)
 * with its combining marks dropped, so `é` and `e` typed whole or apart match, then upper- and
 * lower-cased, so `ß` matches `SS` and a final `ς` matches `σ`.
 */
function foldText(text: string): string {
  return text.normalize('NFD').replaceAll(marks, '').toUpperCase().toLowerCase();
}

function testText(operator: FilterCondition['operator'], wanted: string, value: Scalar): boolean {
  const text = foldText(String(value));
  // The operand compares as written, spaces included; only a blank one is incomplete.
  const needle = foldText(wanted);
  if (operator === 'equals' || operator === 'not-equals') return text === needle;
  if (operator === 'starts-with') return text.startsWith(needle);
  return text.includes(needle);
}

const numericText = /^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?\s*$/i;

/** A number, or a text that is one written plainly (`300`, ` -4.5 `, `2.5e2`); else `null`. */
function toNumber(value: Scalar): number | null {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && numericText.test(value) ? Number(value) : null;
}

function testNumber(condition: FilterCondition, scalar: Scalar): boolean {
  const value = toNumber(scalar);
  if (value === null) return false;
  const wanted = condition.value;
  if (isNumberRange(wanted)) {
    const { min, max } = wanted;
    return (typeof min !== 'number' || value >= min) && (typeof max !== 'number' || value <= max);
  }
  if (typeof wanted !== 'number') return false;
  const bound = wanted;
  switch (condition.operator) {
    case 'less-than':
      return value < bound;
    case 'at-most':
      return value <= bound;
    case 'greater-than':
      return value > bound;
    case 'at-least':
      return value >= bound;
    default:
      return value === bound;
  }
}

/** One condition compiled for testing values: its value kind and the day rule's time zone. */
interface ConditionTest {
  condition: FilterCondition;
  kind: ReturnType<typeof getFilterValueKind>;
  timeZone: string | undefined;
}

function testDate({ condition, timeZone }: ConditionTest, value: Scalar): boolean {
  const day = toDay(value, timeZone);
  const wanted: FilterValue = condition.value;
  if (day === null) return false;
  if (isDateRange(wanted)) return day >= wanted.start && day <= wanted.end;
  if (condition.operator === 'before') return day < String(wanted);
  if (condition.operator === 'after') return day > String(wanted);
  return day === wanted;
}

/** Whether one of the record's values passes the condition, before negation. */
function testValue(test: ConditionTest, value: Scalar): boolean {
  const { condition, kind } = test;
  if (kind === 'list') return readList(condition.value).includes(String(value));
  if (kind === 'boolean') return value === condition.value;
  if (kind === 'number' || kind === 'number-range') return testNumber(condition, value);
  if (kind === 'date' || kind === 'date-range') return testDate(test, value);
  const wanted = typeof condition.value === 'string' ? condition.value : '';
  return testText(condition.operator, wanted, value);
}

const negated = new Set<FilterCondition['operator']>(['not-contains', 'not-equals', 'none-of']);

const passAll = () => true;

/**
 * A test of a record's value against a condition on `field`, compiled once: see
 * `matchesFilterCondition`, with days read in `options.timeZone` (the local time zone without).
 */
export function createConditionTest(
  condition: FilterCondition,
  field: FilterField,
  options: FilterMatchOptions = {},
): (value: FilterRecordValue) => boolean {
  if (!isFilterConditionComplete(condition, field)) return passAll;
  if (condition.operator === 'empty') return isEmptyRecordValue;
  if (condition.operator === 'not-empty') return (value) => !isEmptyRecordValue(value);
  const kind = getFilterValueKind(field.type, condition.operator);
  const test: ConditionTest = { condition, kind, timeZone: options.timeZone };
  const isNegated = negated.has(condition.operator);
  return (value) => toScalars(value).some((entry) => testValue(test, entry)) !== isNegated;
}

/**
 * Whether a record's value passes a condition on `field`. A condition missing its value passes
 * every record. A list value passes when one of its entries does, and fails a negated operator
 * (`not-contains`, `not-equals`, `none-of`) when one of its entries matches. Text compares without
 * case or accents; numbers also read plainly written numeric text; dates compare by day, an
 * instant's in the local time zone (`createFilterMatcher` takes another zone).
 */
export function matchesFilterCondition(
  value: FilterRecordValue,
  condition: FilterCondition,
  field: FilterField,
): boolean {
  return createConditionTest(condition, field)(value);
}

/**
 * A test of a record against every condition, reading each field's value with `getValue`.
 * Conditions on unknown fields and conditions missing their value pass every record.
 */
export function createFilterMatcher<T>(
  options: FilterMatchOptions & {
    conditions: readonly FilterCondition[];
    fields: readonly FilterField[];
    getValue: FilterValueGetter<T>;
  },
): (record: T) => boolean {
  const { conditions, fields, getValue, timeZone } = options;
  const tests = conditions.flatMap((condition) => {
    const field = fields.find((candidate) => candidate.id === condition.field);
    return field
      ? [{ id: field.id, test: createConditionTest(condition, field, { timeZone }) }]
      : [];
  });
  return (record) => tests.every(({ id, test }) => test(getValue(record, id)));
}
