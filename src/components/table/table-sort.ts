import type { Key, SortDescriptor, SortDirection } from '../../core/props.js';
import {
  compareCellValues,
  getCellValue,
  getTextCollator,
  type TableCellValue,
  type TableRow,
  type TableValueColumn,
} from './table-rows.js';

/** One sort, a list of sorts applied in priority order, or none. */
export type TableSort = SortDescriptor | readonly SortDescriptor[] | null | undefined;

interface SortKey<T> {
  column: TableValueColumn<T>;
  sign: 1 | -1;
}

/** The next step of a column's sort: ascending, descending, then unsorted. */
function nextDirection(existing: SortDescriptor | undefined): SortDirection | null {
  if (!existing) return 'ascending';
  return existing.direction === 'ascending' ? 'descending' : null;
}

function toSortKeys<T>(
  columns: readonly TableValueColumn<T>[],
  sort: TableSort,
): readonly SortKey<T>[] {
  return toSortDescriptors(sort).flatMap((descriptor) => {
    const column = columns.find((candidate) => candidate.id === String(descriptor.column));
    return column ? [{ column, sign: descriptor.direction === 'descending' ? -1 : 1 }] : [];
  });
}

/** A sort as a list in priority order. */
export function toSortDescriptors(sort: TableSort): readonly SortDescriptor[] {
  if (!sort) return [];
  return 'column' in sort ? [sort] : sort;
}

/**
 * A comparison of rows by the sort's columns in priority order, each later column breaking the
 * ties of the earlier ones and text collated in `locale`, or null when no sorted column exists.
 * Each value is read once per row.
 */
export function createRowComparator<T extends TableRow>(
  columns: readonly TableValueColumn<T>[],
  sort: TableSort,
  locale: string,
): ((left: T, right: T) => number) | null {
  const keys = toSortKeys(columns, sort);
  if (keys.length === 0) return null;
  const collator = getTextCollator(locale);
  const cache = new Map<T, readonly TableCellValue[]>();
  const read = (row: T) => {
    let values = cache.get(row);
    if (!values) {
      values = keys.map((key) => getCellValue(row, key.column));
      cache.set(row, values);
    }
    return values;
  };
  return (left, right) => {
    const a = read(left);
    const b = read(right);
    for (const [index, key] of keys.entries()) {
      const order = compareCellValues(a[index], b[index], collator) * key.sign;
      if (order !== 0) return order;
    }
    return 0;
  };
}

/** How `sortTableRows` orders rows. */
export interface TableRowsSort<T> {
  /** The columns the sort may name, read with their values. */
  columns: readonly TableValueColumn<T>[];
  /** One descriptor, several in priority order, or none. */
  sort: TableSort;
  /** The BCP 47 locale whose collation orders text, such as the provider's. */
  locale: string;
}

/**
 * The rows ordered by the sort, one descriptor or several in priority order, text collated in the
 * locale. Rows the sort cannot separate keep their given order. Without a sort or a matching
 * column the rows are returned unchanged; the input array is never modified.
 */
export function sortTableRows<T extends TableRow>(
  rows: readonly T[],
  { columns, sort, locale }: TableRowsSort<T>,
): readonly T[] {
  const compare = createRowComparator(columns, sort, locale);
  if (!compare) return rows;
  return [...rows].sort(compare);
}

/**
 * The sort list after a press on `column`'s header. Its direction steps from unsorted to
 * ascending, descending and unsorted again. A plain press sorts by that column alone; an additive
 * press (with Shift) keeps the other columns, changing the column in place or adding it last.
 */
export function nextSortDescriptors(
  current: readonly SortDescriptor[],
  column: Key,
  isAdditive: boolean,
): SortDescriptor[] {
  const isPressed = (descriptor: SortDescriptor) => String(descriptor.column) === String(column);
  const existing = current.find(isPressed);
  const direction = nextDirection(existing);
  const next = direction ? { column, direction } : null;
  if (!isAdditive) return next ? [next] : [];
  if (!existing) return next ? [...current, next] : [...current];
  return current.flatMap((descriptor) =>
    isPressed(descriptor) ? (next ? [next] : []) : [descriptor],
  );
}
