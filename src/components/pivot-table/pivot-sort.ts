// A pivot's sort in pivot terms (the row groups, or a value under a column key) and the table
// column it sorts, both ways (specs/PIVOT-TABLE.md, UIC-PIVOT-TABLE-2.6).

import type { SortDescriptor, SortDirection } from '../../core/props.js';
import type { PivotKey, PivotLayout, PivotResult } from '../../utils/pivot.js';
import { getValueIds } from './pivot-columns.js';

/** What a pivot sorts by: the row groups in key order, or a value's aggregates. */
export type PivotSortTarget =
  | { by: 'rows' }
  | {
      by: 'value';
      /** The value's `id`, or its field when it has none. */
      value: string;
      /**
       * The column key path whose aggregates sort, outermost field first. Without column fields
       * the one value column sorts; with them, leaving it out sorts by the value's row total.
       */
      column?: readonly PivotKey[] | undefined;
    };

/** A pivot's sort: what it sorts by and in which direction. */
export type PivotSort = PivotSortTarget & { direction: SortDirection };

/** Each sortable table column's target, by the column's id. */
type PivotSortTargets = ReadonlyMap<string, PivotSortTarget>;

/** The sort targets of the columns a layout and its result draw. */
export function getPivotSortTargets(layout: PivotLayout, result: PivotResult): PivotSortTargets {
  const ids = getValueIds(layout.values);
  const hasColumnFields = layout.columns.length > 0;
  const targets = new Map<string, PivotSortTarget>([['row', { by: 'rows' }]]);
  layout.values.forEach((value, index) => {
    const id = ids[index];
    const name = value.id ?? value.field;
    for (const column of result.columns) {
      targets.set(
        `value:${column.key}:${id}`,
        hasColumnFields
          ? { by: 'value', value: name, column: column.path }
          : { by: 'value', value: name },
      );
    }
    if (hasColumnFields) targets.set(`total:${id}`, { by: 'value', value: name });
  });
  return targets;
}

const sameTarget = (left: PivotSortTarget, right: PivotSortTarget) =>
  left.by === 'rows'
    ? right.by === 'rows'
    : right.by === 'value' &&
      left.value === right.value &&
      JSON.stringify(left.column ?? null) === JSON.stringify(right.column ?? null);

/** The table sort for a pivot sort, or null when no drawn column matches it. */
export function toTableSort(
  sort: PivotSort | null,
  targets: PivotSortTargets,
): SortDescriptor | null {
  if (sort === null) return null;
  for (const [column, target] of targets) {
    if (sameTarget(target, sort)) return { column, direction: sort.direction };
  }
  return null;
}

/** The pivot sort for a table sort, or null for no sort or a column the pivot does not know. */
export function toPivotSort(
  descriptor: SortDescriptor | null,
  targets: PivotSortTargets,
): PivotSort | null {
  const target = descriptor === null ? undefined : targets.get(String(descriptor.column));
  return descriptor && target ? { ...target, direction: descriptor.direction } : null;
}
