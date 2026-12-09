'use client';

import { useEffect, useMemo } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps, ExpansionProps } from '../../core/events.js';
import type { BaseProps, RefProps, SortDescriptor } from '../../core/props.js';
import { useStrings } from '../../core/provider.js';
import { useLocale } from '../../primitives/index.js';
import {
  pivot,
  type PivotLayout,
  type PivotRecord,
  type PivotResult,
  type PivotRow,
} from '../../utils/pivot.js';
import { Table, type TableProps } from '../table/table.js';
import { sortTableRows } from '../table/table-sort.js';
import { createPivotColumns, type PivotTableField, type PivotTableRow } from './pivot-columns.js';
import { PivotFieldChooser } from './pivot-field-chooser.js';
import { getPivotSortTargets, type PivotSort, toPivotSort, toTableSort } from './pivot-sort.js';
import { pivotTableHooks as hooks } from './pivot-table-hooks.js';

export type { PivotTableField } from './pivot-columns.js';
export type { PivotSort, PivotSortTarget } from './pivot-sort.js';

/** The table props a pivot passes through unchanged: status, size, header and row presentation. */
type PivotTablePassedProps = Pick<
  TableProps<PivotTableRow>,
  | 'isLoading'
  | 'loadingMessage'
  | 'errorMessage'
  | 'onRetry'
  | 'emptyState'
  | 'size'
  | 'stickyHeader'
  | 'cellWrap'
  | 'virtualized'
  | 'rowHeight'
  | 'estimatedRowHeight'
  | 'handleRef'
>;

export interface PivotTableProps
  extends
    BaseProps,
    AriaLabellingProps,
    ExpansionProps,
    RefProps<HTMLDivElement>,
    PivotTablePassedProps {
  /** The records to pivot, as plain data. */
  records: readonly PivotRecord[];
  /** The fields the table offers: their labels, formats and the chooser's cards. */
  fields: readonly PivotTableField[];
  /** The row fields, column fields and values, controlled. */
  layout?: PivotLayout | undefined;
  /** The row fields, column fields and values at first, uncontrolled. */
  defaultLayout?: PivotLayout | undefined;
  /** Called with the layout after each change in the field chooser. */
  onLayoutChange?: ((layout: PivotLayout) => void) | undefined;
  /** Draws the field chooser above the table. */
  fieldChooser?: boolean | undefined;
  /** The sort, controlled: the row groups in key order, or a value's aggregates. */
  sort?: PivotSort | null | undefined;
  /** The sort at first, uncontrolled. */
  defaultSort?: PivotSort | null | undefined;
  /** Called with the sort after a header press, or with null when it leaves with its column. */
  onSortChange?: ((sort: PivotSort | null) => void) | undefined;
}

const emptyLayout: PivotLayout = { rows: [], columns: [], values: [] };

// The table encodes its row keys itself, so group keys that hold spaces stay distinct.
function toTableRow(group: PivotRow, order: number): PivotTableRow {
  return { id: group.key, group, order };
}

type RowOrder = (rows: readonly PivotTableRow[]) => readonly PivotTableRow[];

/**
 * A group's child rows in the sort's order, the same array for a group each time it is asked
 * while the sort holds; nothing when flat.
 */
function useChildRows(isNested: boolean, order: RowOrder) {
  return useMemo(() => {
    if (!isNested) return undefined;
    const known = new WeakMap<PivotRow, readonly PivotTableRow[]>();
    return ({ group }: PivotTableRow) => {
      if (!group) return undefined;
      const rows = known.get(group) ?? order(group.children.map(toTableRow));
      known.set(group, rows);
      return rows;
    };
  }, [isNested, order]);
}

/**
 * The sort in pivot terms, held or controlled, and the table sort it draws as. A sort whose
 * column leaves with its key or value is dropped and reported.
 */
function usePivotSort(
  props: Pick<PivotTableProps, 'sort' | 'defaultSort' | 'onSortChange'>,
  targets: ReturnType<typeof getPivotSortTargets>,
) {
  const [sort, setSort] = useControllableState(
    props.sort,
    props.defaultSort ?? null,
    props.onSortChange,
  );
  const descriptor = useMemo(() => toTableSort(sort, targets), [sort, targets]);
  const isStale = sort !== null && descriptor === null;
  useEffect(() => {
    if (isStale) setSort(null);
  }, [isStale, setSort]);
  return {
    descriptor,
    onSortChange: (next: SortDescriptor | null) => setSort(toPivotSort(next, targets)),
  };
}

interface SortedRowsInput {
  layout: PivotLayout;
  result: PivotResult;
  columns: TableProps<PivotTableRow>['columns'];
  locale: string;
}

/** The table's rows and child rows in the sort's order, and the sort as the table takes it. */
function useSortedRows(
  { layout, result, columns, locale }: SortedRowsInput,
  sortProps: Pick<PivotTableProps, 'sort' | 'defaultSort' | 'onSortChange'>,
) {
  const targets = useMemo(() => getPivotSortTargets(layout, result), [layout, result]);
  const sorting = usePivotSort(sortProps, targets);
  const { descriptor } = sorting;
  const order = useMemo<RowOrder>(
    () => (groups) => sortTableRows(groups, { columns, sort: descriptor, locale }),
    [columns, descriptor, locale],
  );
  const isGrouped = layout.rows.length > 0;
  const rows = useMemo(
    () =>
      isGrouped ? order(result.rows.map(toTableRow)) : [{ id: 'total', group: null, order: 0 }],
    [result, isGrouped, order],
  );
  const getChildRows = useChildRows(layout.rows.length > 1, order);
  return { rows, getChildRows, sorting };
}

/**
 * A pivot of plain records: rows grouped by row fields in expandable groups, columns by column
 * fields, cells aggregating value fields, with row and column totals and sortable columns, drawn
 * as a `Table`. An optional field chooser moves fields between rows, columns and values.
 */
export function PivotTable({
  records,
  fields,
  layout,
  defaultLayout,
  onLayoutChange,
  fieldChooser = false,
  sort,
  defaultSort,
  onSortChange,
  expandedKeys,
  defaultExpandedKeys,
  onExpandedChange,
  className,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-details': ariaDetails,
  ref,
  isLoading,
  loadingMessage,
  errorMessage,
  onRetry,
  emptyState,
  size,
  stickyHeader,
  cellWrap,
  virtualized,
  rowHeight,
  estimatedRowHeight,
  handleRef,
  ...rest
}: PivotTableProps) {
  const strings = useStrings();
  const { locale } = useLocale();
  const [current, setCurrent] = useControllableState(
    layout,
    defaultLayout ?? emptyLayout,
    onLayoutChange,
  );
  const result = useMemo(() => pivot(records, current, locale), [records, current, locale]);
  const { columns, groups } = useMemo(
    () => createPivotColumns({ result, layout: current, fields, strings, locale }),
    [result, current, fields, strings, locale],
  );
  const { rows, getChildRows, sorting } = useSortedRows(
    { layout: current, result, columns, locale },
    { sort, defaultSort, onSortChange },
  );
  return (
    <div {...hooks.root({ className, props: rest })} id={id} ref={ref}>
      {fieldChooser ? (
        <PivotFieldChooser fields={fields} layout={current} onLayoutChange={setCurrent} />
      ) : null}
      <Table
        className={hooks.slotClass('table')}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-details={ariaDetails}
        columns={columns}
        columnGroups={groups}
        rows={rows}
        getChildRows={getChildRows}
        expandedKeys={expandedKeys}
        defaultExpandedKeys={defaultExpandedKeys}
        onExpandedChange={onExpandedChange}
        sortDescriptor={sorting.descriptor}
        onSortChange={sorting.onSortChange}
        {...{ isLoading, loadingMessage, errorMessage, onRetry, emptyState, size, stickyHeader }}
        {...{ cellWrap, virtualized, rowHeight, estimatedRowHeight, handleRef }}
      />
    </div>
  );
}
