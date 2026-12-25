// Pivot of plain records (specs/PIVOT-TABLE.md): groups by row and column fields and aggregates
// value fields per group, with row, column and grand totals computed from the records.

import { getCollator } from './intl-format.js';
import { isDate } from './is-date.js';
import { toZonedDay } from './local-day.js';
import { summarizeNumbers } from './summarize-numbers.js';
/** A record a pivot reads: plain data whose fields are named by key. */
// oxlint-disable-next-line quality/no-unsafe-dictionary-type -- the caller's own records, of any shape; the pivot reads each named field as a key or a number before use
export type PivotRecord = Readonly<Record<string, unknown>>;

/** The value a group's records share in a row or column field; `null` for an empty value. */
export type PivotKey = string | number | boolean | null;

/** A built-in aggregation of a value field. */
export type PivotAggregateName = 'sum' | 'count' | 'min' | 'max' | 'average';

/** A custom aggregation: the group's values of the field (empty ones included) to one number. */
export type PivotAggregateFunction = (values: readonly unknown[]) => number | null;

/** A value field of a pivot and how its values aggregate. */
export interface PivotValue {
  /** The field whose values aggregate. */
  field: string;
  /** How they aggregate. Defaults to `sum`. */
  aggregate?: PivotAggregateName | PivotAggregateFunction | undefined;
  /** The value's header, instead of the aggregation and the field's label. */
  label?: string | undefined;
  /**
   * The value's identity, unique among the layout's values, which keeps its columns' sort and
   * focus as values move. Defaults to its field, aggregation and label; give one to tell apart
   * values those leave equal, such as two custom aggregations of one field.
   */
  id?: string | undefined;
}

/** Which fields group the rows, which group the columns, and which aggregate in the cells. */
export interface PivotLayout {
  /** Fields that group the rows, outermost first. */
  rows: readonly string[];
  /** Fields that group the columns, outermost first. */
  columns: readonly string[];
  /** The values each cell aggregates, in order. */
  values: readonly PivotValue[];
}

/** Aggregates in layout value order; `null` where a value has nothing to aggregate. */
export type PivotAggregates = readonly (number | null)[];

/** A column of a pivot: one combination of the column fields' keys. */
export interface PivotColumn {
  /** Identifies the column: its path as JSON. */
  key: string;
  /** Its key in each column field, outermost first. */
  path: readonly PivotKey[];
}

/** A row group of a pivot, with its cells, its total and the groups of the next row field. */
export interface PivotRow {
  /** Identifies the group: its path as JSON. */
  key: string;
  /** The row field this group's level groups by. */
  field: string;
  /** The group's key in that field. */
  value: PivotKey;
  /** Its key in each row field down to its own, outermost first. */
  path: readonly PivotKey[];
  /** The aggregates of the group's records in each column, by column key; absent without records. */
  cells: Readonly<Record<string, PivotAggregates>>;
  /** The aggregates of all the group's records. */
  total: PivotAggregates;
  /** The groups of the next row field within this one; none at the last row field. */
  children: readonly PivotRow[];
}

/** The result of a pivot. */
export interface PivotResult {
  rows: readonly PivotRow[];
  columns: readonly PivotColumn[];
  /** The aggregates of every record in each column, by column key. */
  totals: Readonly<Record<string, PivotAggregates>>;
  /** The aggregates of every record. */
  grandTotal: PivotAggregates;
}

interface KeyGroup {
  key: PivotKey;
  records: PivotRecord[];
}

/** A record's own value in a field; a member it inherits, such as `toString`, is no field. */
// oxlint-disable-next-line quality/no-unknown-returns -- a caller's record field, read as a key or a number by the caller before use
function readField(record: PivotRecord, field: string): unknown {
  return Object.hasOwn(record, field) ? record[field] : undefined;
}

function readKey(record: PivotRecord, field: string, timeZone: string | undefined): PivotKey {
  const value = readField(record, field);
  if (value === undefined || value === null || value === '') return null;
  // JSON has no non-finite numbers: NaN would share the empty group's `null` key.
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  // A date groups by its day, as a table's row groups do, not by its instant.
  if (isDate(value)) return toZonedDay(value, timeZone);
  return String(value);
}

/** Orders keys by type: numbers by value, then text naturally, then false before true, then empty. */
function compareKeys(left: PivotKey, right: PivotKey, collator: Intl.Collator): number {
  if (left === null || right === null) return (left === null ? 1 : 0) - (right === null ? 1 : 0);
  if (typeof left === 'number') return typeof right === 'number' ? left - right : -1;
  if (typeof right === 'number') return 1;
  if (typeof left === 'string')
    return typeof right === 'string' ? collator.compare(left, right) : -1;
  if (typeof right === 'string') return 1;
  return Number(left) - Number(right);
}

/** The layout being pivoted, the collation of its text keys and the time zone of its days. */
interface Pivoting {
  layout: PivotLayout;
  collator: Intl.Collator;
  timeZone: string | undefined;
}

/** The records grouped by their key in `field`, groups in key order. */
function groupRecords(
  records: readonly PivotRecord[],
  field: string,
  { collator, timeZone }: Pivoting,
): KeyGroup[] {
  const groups = new Map<string, KeyGroup>();
  for (const record of records) {
    const key = readKey(record, field, timeZone);
    const id = JSON.stringify(key);
    const group = groups.get(id) ?? { key, records: [] };
    group.records.push(record);
    groups.set(id, group);
  }
  return [...groups.values()].sort((left, right) => compareKeys(left.key, right.key, collator));
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- this is the boundary reader: it checks an unchecked value and returns a typed one.
function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

/**
 * One value's aggregate over records: `count` counts the non-empty values; `sum`, `min`, `max` and
 * `average` read the finite numbers and give `null` without one; a function gets every value.
 */
function aggregateValue(records: readonly PivotRecord[], value: PivotValue): number | null {
  const values = records.map((record) => readField(record, value.field));
  const { aggregate = 'sum' } = value;
  if (typeof aggregate === 'function') return aggregate(values);
  if (aggregate === 'count') return values.filter(isPresent).length;
  const summary = summarizeNumbers(values);
  if (summary.count === 0) return null;
  if (aggregate !== 'average') return summary[aggregate];
  if (Number.isFinite(summary.sum)) return summary.sum / summary.count;
  // The mean stays between the extrema even when adding finite values overflowed.
  const scale = Math.max(Math.abs(summary.min), Math.abs(summary.max));
  let scaled = 0;
  for (const entry of values) {
    if (typeof entry === 'number' && Number.isFinite(entry)) scaled += entry / scale;
  }
  return (scaled / summary.count) * scale;
}

function aggregateAll(records: readonly PivotRecord[], layout: PivotLayout): PivotAggregates {
  return layout.values.map((value) => aggregateValue(records, value));
}

function columnKey(record: PivotRecord, { layout, timeZone }: Pivoting): string {
  return JSON.stringify(layout.columns.map((field) => readKey(record, field, timeZone)));
}

/** The aggregates of records in each column they fall in, by column key. */
function aggregateColumns(records: readonly PivotRecord[], at: Pivoting) {
  const byColumn = new Map<string, PivotRecord[]>();
  for (const record of records) {
    const key = columnKey(record, at);
    const members = byColumn.get(key) ?? [];
    members.push(record);
    byColumn.set(key, members);
  }
  return Object.fromEntries(
    [...byColumn].map(([key, members]) => [key, aggregateAll(members, at.layout)]),
  );
}

function buildColumns(
  records: readonly PivotRecord[],
  path: readonly PivotKey[],
  at: Pivoting,
): PivotColumn[] {
  const field = at.layout.columns[path.length];
  if (field === undefined) return [{ key: JSON.stringify(path), path }];
  return groupRecords(records, field, at).flatMap((group) =>
    buildColumns(group.records, [...path, group.key], at),
  );
}

function buildRows(
  records: readonly PivotRecord[],
  parent: readonly PivotKey[],
  at: Pivoting,
): PivotRow[] {
  const { layout } = at;
  const field = layout.rows[parent.length];
  if (field === undefined) return [];
  return groupRecords(records, field, at).map((group) => {
    const path = [...parent, group.key];
    return {
      key: JSON.stringify(path),
      field,
      value: group.key,
      path,
      cells: aggregateColumns(group.records, at),
      total: aggregateAll(group.records, layout),
      children: buildRows(group.records, path, at),
    };
  });
}

/** How a pivot reads its keys, where a locale alone does not say it. */
export interface PivotLocale {
  /** The BCP 47 locale text keys are ordered in. */
  locale: string;
  /** The IANA time zone whose days `Date` values group by. Defaults to the runtime's. */
  timeZone?: string | undefined;
}

/**
 * Pivots records: rows grouped by the layout's row fields (nested, outermost first) and columns by
 * its column fields, every cell and total aggregating the values over the records it covers. Keys
 * order numbers first (numerically), then text (naturally in `locale`, ignoring case), then
 * booleans (false before true), and empty values last as `null` keys. A `Date` groups by its day,
 * `YYYY-MM-DD`, in the given time zone (UIC-PIVOT-TABLE-1.1).
 */
export function pivot(
  records: readonly PivotRecord[],
  layout: PivotLayout,
  locale: string | PivotLocale,
): PivotResult {
  const reading: PivotLocale = typeof locale === 'string' ? { locale } : locale;
  const at: Pivoting = {
    layout,
    collator: getCollator(reading.locale, { numeric: true, sensitivity: 'base' }),
    timeZone: reading.timeZone,
  };
  return {
    rows: buildRows(records, [], at),
    columns: buildColumns(records, [], at),
    totals: aggregateColumns(records, at),
    grandTotal: aggregateAll(records, layout),
  };
}
