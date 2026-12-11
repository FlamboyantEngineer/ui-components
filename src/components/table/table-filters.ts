import type { NumberBounds } from '../../core/props.js';
import { isDate } from '../../utils/is-date.js';
import { toZonedDay } from '../../utils/local-day.js';
import type { DateRangeValue } from '../date-time-field/date-time-field.js';
import {
  createFoldedTermsTest,
  normalizeMatchText,
  splitMatchTerms,
} from '../text-match/match-ranges.js';
import {
  getCellValue,
  getRowText,
  getTextCollator,
  isTextValue,
  type TableCellValue,
  type TableColumn,
  type TableRow,
} from './table-rows.js';

/**
 * How a column filters: `text` keeps cells containing the text, `number` and `date` keep cells
 * inside a range, and `set` keeps cells holding one of the ticked values, listed from `options` or
 * else from the values in the rows.
 */
export type TableColumnFilter =
  { type: 'text' | 'number' | 'date' } | { type: 'set'; options?: readonly string[] | undefined };

/**
 * One column's filter value: the text of a `text` filter, a `NumberBounds`, a range of
 * `YYYY-MM-DD` dates, or the ticked values of a `set` filter.
 */
export type TableColumnFilterValue = string | NumberBounds | DateRangeValue | readonly string[];

/** Everything that filters a table: the search query and each filtered column's value. */
export interface TableFilter {
  /** Keeps the rows whose text contains every whitespace-separated term, ignoring case. */
  query?: string | undefined;
  /** Filter values by column id. */
  columns?: Readonly<Record<string, TableColumnFilterValue>> | undefined;
}

type FilterColumn<T> = Pick<TableColumn<T>, 'id' | 'getValue' | 'filter'>;

type CellTest = (value: TableCellValue) => boolean;

const isoDay = /^\d{4}-\d{2}-\d{2}/;
/** Folded row texts by the columns array they were read from, then by row. */
const foldedRowTexts = new WeakMap<readonly object[], WeakMap<object, string>>();

function isNumberRange(value: TableColumnFilterValue): value is NumberBounds {
  return typeof value === 'object' && !Array.isArray(value) && !('start' in value);
}

function isDateRange(value: TableColumnFilterValue): value is DateRangeValue {
  return typeof value === 'object' && !Array.isArray(value) && 'start' in value;
}

function isBound(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * A cell's day as `YYYY-MM-DD`: a date's in local time (years 1 to 9999), or that of a text
 * starting with one.
 */
function toDay(value: TableCellValue, timeZone: string | undefined): string | null {
  if (isDate(value)) return toZonedDay(value, timeZone);
  return typeof value === 'string' && isoDay.test(value) ? value.slice(0, 10) : null;
}

/** Collection filters match text without case or accents, as every filter in the library does. */
const foldAccents = { ignoreAccents: true };

function testText(text: string): CellTest {
  const needle = normalizeMatchText(text.trim(), foldAccents);
  return (value) =>
    isTextValue(value) && normalizeMatchText(String(value), foldAccents).includes(needle);
}

function testNumber({ min, max }: NumberBounds): CellTest {
  return (value) =>
    typeof value === 'number' && (!isBound(min) || value >= min) && (!isBound(max) || value <= max);
}

function testDate({ start, end }: DateRangeValue, timeZone: string | undefined): CellTest {
  return (value) => {
    const day = toDay(value, timeZone);
    return day !== null && day >= start && day <= end;
  };
}

function testSet(values: readonly string[]): CellTest {
  const ticked = new Set(values);
  return (value) => value !== null && value !== undefined && ticked.has(String(value));
}

/** The test a column's filter value makes of a cell, or null when the value filters nothing. */
function createCellTest(value: TableColumnFilterValue, timeZone?: string): CellTest | null {
  if (typeof value === 'string') return value.trim() ? testText(value) : null;
  if (Array.isArray(value)) return value.length > 0 ? testSet(value) : null;
  if (isDateRange(value)) return testDate(value, timeZone);
  if (isNumberRange(value))
    return isBound(value.min) || isBound(value.max) ? testNumber(value) : null;
  return null;
}

/** Whether a column filter value filters nothing: empty text, no ticked values or open bounds. */
export function isEmptyFilterValue(value: TableColumnFilterValue | undefined): boolean {
  return value === undefined || createCellTest(value) === null;
}

/** `filter` with one column's value replaced, or removed when `value` is null or filters nothing. */
export function setColumnFilter(
  filter: TableFilter,
  columnId: string,
  value: TableColumnFilterValue | null,
): TableFilter {
  const { [columnId]: _previous, ...others } = filter.columns ?? {};
  const columns =
    value === null || isEmptyFilterValue(value) ? others : { ...others, [columnId]: value };
  return { ...filter, columns };
}

/**
 * A row's text in `columns`, folded for matching, cached for that row and that array of columns,
 * so later keystrokes of a query only search it.
 */
function readFoldedRowText<T extends TableRow>(row: T, columns: readonly FilterColumn<T>[]) {
  let texts = foldedRowTexts.get(columns) as WeakMap<T, string> | undefined;
  if (!texts) {
    texts = new WeakMap();
    foldedRowTexts.set(columns, texts);
  }
  let text = texts.get(row);
  if (text === undefined) {
    text = normalizeMatchText(getRowText(row, columns), foldAccents);
    texts.set(row, text);
  }
  return text;
}

/**
 * A test of a row against the filter: its text in `columns` contains every term of the query, and
 * each filtered column's cell passes that column's filter. Null when the filter keeps every row.
 */
export function createRowMatcher<T extends TableRow>(
  columns: readonly FilterColumn<T>[],
  filter: TableFilter,
  timeZone?: string,
): ((row: T) => boolean) | null {
  const terms = splitMatchTerms(filter.query ?? '', foldAccents);
  const tests = Object.entries(filter.columns ?? {}).flatMap(([id, value]) => {
    const column = columns.find((candidate) => candidate.id === id);
    const test = createCellTest(value, timeZone);
    return column && test ? [{ column, test }] : [];
  });
  if (terms.length === 0 && tests.length === 0) return null;
  const matchesTerms = createFoldedTermsTest(terms, foldAccents);
  return (row) => {
    return (
      (terms.length === 0 || matchesTerms(readFoldedRowText(row, columns))) &&
      tests.every(({ column, test }) => test(getCellValue(row, column)))
    );
  };
}

/** What `filterTableRows` filters by. */
export interface TableRowFilterOptions<T extends TableRow> {
  /** The columns whose text the query searches and whose filters apply. */
  columns: readonly Pick<TableColumn<T>, 'id' | 'getValue' | 'filter'>[];
  filter: TableFilter;
  /** The time zone a date's day is read in, as the table reads it in the provider's; else local. */
  timeZone?: string | undefined;
}

/**
 * The rows the filter keeps: the query's terms are searched in the text of `columns`, and each
 * column value applies that column's filter, reading a date's day in `timeZone`. The input array is
 * never modified.
 */
export function filterTableRows<T extends TableRow>(
  rows: readonly T[],
  { columns, filter, timeZone }: TableRowFilterOptions<T>,
): readonly T[] {
  const matches = createRowMatcher(columns, filter, timeZone);
  return matches ? rows.filter(matches) : rows;
}

/**
 * The values a `set` filter offers: its `options`, else the distinct values in the rows, sorted
 * naturally in `locale`. A table passes every row it holds, nested rows included.
 */
export function listFilterOptions<T extends TableRow>(
  rows: Iterable<T>,
  column: FilterColumn<T>,
  locale: string,
): readonly string[] {
  if (column.filter?.type === 'set' && column.filter.options) return column.filter.options;
  const values = new Set<string>();
  for (const row of rows) {
    const value = getCellValue(row, column);
    if (value !== null && value !== undefined && value !== '') values.add(String(value));
  }
  const collator = getTextCollator(locale);
  return [...values].sort((left, right) => collator.compare(left, right));
}
