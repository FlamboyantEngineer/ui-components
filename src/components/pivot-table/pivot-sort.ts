// A pivot's sort in pivot terms (the row groups, or a value under a column key) and the table
// column it sorts, both ways (specs/PIVOT-TABLE.md, UIC-PIVOT-TABLE-2.6).

import type { SortDescriptor, SortDirection } from '../../core/props.js';
import type { PivotKey, PivotLayout, PivotResult, PivotValue } from '../../utils/pivot.js';
import { requireDefined } from '../../utils/require-defined.js';
import { getValueIds } from './pivot-columns.js';

/** What a pivot sorts by: the row groups in key order, or a value's aggregates. */
export type PivotSortTarget =
  | { by: 'rows' }
  | {
      by: 'value';
      /**
       * The value's `id`, or its field when it has none. Further values over one field without an
       * `id` add their place among them (`boxes`, then `boxes#2`).
       */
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

/**
 * The name a sort gives each value: its `id`, else its field, numbered from the second value on so
 * no two values share a name and none takes another value's `id`.
 */
function getSortNames(values: readonly PivotValue[]): string[] {
  const taken = new Set(values.flatMap((value) => (value.id === undefined ? [] : [value.id])));
  return values.map((value) => {
    if (value.id !== undefined) return value.id;
    let name = value.field;
    for (let place = 2; taken.has(name); place += 1) name = `${value.field}#${place}`;
    taken.add(name);
    return name;
  });
}

/** The sort targets of the columns a layout and its result draw. */
export function getPivotSortTargets(layout: PivotLayout, result: PivotResult): PivotSortTargets {
  const ids = getValueIds(layout.values);
  const names = getSortNames(layout.values);
  const hasColumnFields = layout.columns.length > 0;
  const targets = new Map<string, PivotSortTarget>([['row', { by: 'rows' }]]);
  ids.forEach((id, index) => {
    const name = requireDefined(names[index]);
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
