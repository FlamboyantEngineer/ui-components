'use client';

import type { ReactNode, Ref } from 'react';
import type {
  AriaLabellingProps,
  CollectionSelectionProps,
  ExpansionProps,
} from '../../core/events.js';
import { measuredProperty, splitDataAttributes } from '../../core/hooks.js';
import type {
  BaseProps,
  CallbackResult,
  Key,
  LoadingState,
  RefProps,
  Size,
} from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { Table as AriaTable, useDragAndDrop } from '../../primitives/index.js';
import { fromColumnKey } from '../../utils/from-collection-key.js';
import { memoizeCollection } from '../../utils/memoize-collection.js';
import { readSizeProp } from '../../utils/number-props.js';
import { readOwn } from '../../utils/read-own.js';
import { toColumnKey } from '../../utils/to-collection-key.js';
import { useCollectionDragAndDrop } from '../../utils/use-collection-drag-and-drop.js';
import { useKeptCollectionAttributes } from '../../utils/use-kept-collection-attributes.js';
import { Pagination } from '../pagination/pagination.js';
import { TableBody } from './table-body.js';
import { TableColumnFilter } from './table-column-filter.js';
import { getColumnText, type TableColumnGroup, type TableColumnLayout } from './table-columns.js';
import type { TableEditHistory } from './table-edit-history.js';
import { isEmptyFilterValue, setColumnFilter, type TableFilter } from './table-filters.js';
import { hasTableFooter, TableFooter } from './table-footer.js';
import { readGridTracks } from './table-grid-tracks.js';
import { hasGroupRow } from './table-group-header.js';
import { selectionColumnWidth, TableHeader, type TableHeaderModel } from './table-header.js';
import { tableHooks as hooks } from './table-hooks.js';
import { type TableHandle, useTableHandle } from './table-reveal.js';
import type { TableCellWrap, TableColumn, TableRow } from './table-rows.js';
import { TableScroll } from './table-scroll.js';
import { TableControls } from './table-toolbar.js';
import type { TableChildRows } from './table-tree.js';
import { measuresTableRows } from './table-virtualization.js';
import type { TableCellEdit } from './use-cell-editing.js';
import { useContentWidths } from './use-content-widths.js';
import { useOrderedDropKeys } from './use-ordered-drop-keys.js';
import type { TableGroupingProps } from './use-table-expansion.js';
import { type TableGrid, useTableGrid } from './use-table-grid.js';
import type { TableReorderOptions } from './use-table-reorder.js';
import type { TablePagination, TablePinnedRows } from './use-table-rows.js';
import type { TableSortOptions } from './use-table-sort.js';

export type TableSize = Extract<Size, 'sm' | 'md'>;

/** Caller `data-*` attributes for one row's element. */
export type TableRowAttributes = Pick<BaseProps, `data-${string}`>;

export interface TableProps<T extends TableRow>
  extends
    BaseProps,
    AriaLabellingProps,
    CollectionSelectionProps,
    ExpansionProps,
    TableSortOptions,
    TableGroupingProps<T>,
    RefProps<HTMLDivElement> {
  /** Reports committed cell edits. The host updates its rows. */
  onCellsChange?: ((edits: readonly TableCellEdit<T>[]) => void) | undefined;
  /** Ordinary content in a full-width final row, outside row selection and actions. */
  trailingContent?: ReactNode;
  /** The data columns, in declared order. */
  columns: readonly TableColumn<T>[];
  /** The rows, each with an `id` unique in the table, nested rows included. */
  rows: readonly T[];
  /** Called with the key of the row the reader activates. */
  onRowAction?: ((key: Key) => void) | undefined;
  /** Reports a reader's selection press even when the selected keys stay the same. Defaults to false. */
  allowDuplicateSelectionEvents?: boolean | undefined;
  /** The id of the column holding nested rows' expand buttons. Defaults to the first drawn column. */
  treeColumn?: Key | undefined;
  /** Draws a search box that keeps the rows whose text contains every term. */
  isFilterable?: boolean | undefined;
  /** The search box's name. Defaults to the provider's `filterRows` string. */
  filterLabel?: string | undefined;
  /**
   * Controlled filter: the search query and the column filter values. The caller supplies `rows`
   * filtered; `filterTableRows` filters them as the table does.
   */
  filter?: TableFilter | undefined;
  /** Initial filter while the table owns the filter and filters `rows` itself. */
  defaultFilter?: TableFilter | undefined;
  /** Called with the whole filter after each change to the search box or a column filter. */
  onFilterChange?: ((filter: TableFilter) => void) | undefined;
  /** Group headers drawn above runs of the columns they name. */
  columnGroups?: readonly TableColumnGroup[] | undefined;
  /** Controlled column order, hidden columns and resized widths. */
  columnLayout?: TableColumnLayout | undefined;
  /** Initial column layout while the table owns it and none is stored. */
  defaultColumnLayout?: TableColumnLayout | undefined;
  /** Called with the layout after a column moves, hides or shows, and once when a resize ends. */
  onColumnLayoutChange?: ((layout: TableColumnLayout) => void) | undefined;
  /** A row's child rows, drawn under it once it is expanded. */
  getChildRows?: TableChildRows<T>;
  /** Content of a full-width detail row under a row, drawn once the row is expanded. */
  renderRowDetail?: ((row: T) => ReactNode) | undefined;
  /**
   * Records the cell edits the table reports, and applies its undo and redo through
   * `onCellsChange`; Control or Command with Z undoes on the table.
   */
  editHistory?: TableEditHistory | undefined;
  /**
   * Top-level rows, by id, that stay at the top or the bottom of the body while it scrolls, on
   * every page, outside filtering, sorting, paging, grouping and reordering.
   */
  pinnedRows?: TablePinnedRows | undefined;
  /** Shows the rows one page at a time under a page navigation. */
  pagination?: TablePagination | undefined;
  /** Asks for more rows when the end of the rows scrolls into view. */
  onLoadMore?: (() => void) | undefined;
  /**
   * What is loading: `loading` replaces the rows with a loading notice while they are fetched,
   * `loadingMore` adds a loading row after them.
   */
  loadingState?: LoadingState | undefined;
  /** The loading notice. Defaults to the provider's `loading` string. */
  loadingMessage?: ReactNode;
  /** Replaces the rows with an error notice; wins over loading. */
  errorMessage?: ReactNode;
  /** Adds a retry button to the error notice. */
  onRetry?: (() => CallbackResult) | undefined;
  /** The notice when there are no rows. Defaults to the provider's `noResults` string. */
  emptyState?: ReactNode;
  /** Caller `data-*` attributes per row, such as a change or status mark; hook values win. */
  getRowAttributes?: ((row: T) => TableRowAttributes) | undefined;
  /** Content of a trailing actions cell per row, such as icon buttons or a menu trigger. */
  renderRowActions?: ((row: T) => ReactNode) | undefined;
  /** Width of the actions column in pixels. Defaults to 44. */
  actionsColumnWidth?: number | undefined;
  /** Turns on row reordering by drag and drop and Alt+Arrow keys. */
  reorder?: TableReorderOptions<T> | undefined;
  /** Storage key under which the column layout (order, hidden columns, resized widths) persists. */
  persistKey?: string | undefined;
  /** How cells wrap their text, unless their column sets `cellWrap`. Defaults to `nowrap`. */
  cellWrap?: TableCellWrap | undefined;
  /** Row size. Defaults to `md`. */
  size?: TableSize | undefined;
  /** Keeps the header in view while the table scrolls. */
  stickyHeader?: boolean | undefined;
  /**
   * Renders only the rows in view. Unset, a table with more than 100 rows
   * on its current page, counting nested rows, does so unless it
   * pins a column or rows, or wraps cells in rows of a set `rowHeight`; `false` always draws every row.
   */
  virtualized?: boolean | undefined;
  /**
   * How many rows a table that virtualizes draws on the server and while hydrating, as a plain
   * table, before it virtualizes on the client. Defaults to 20.
   */
  serverRowCount?: number | undefined;
  /**
   * Row height in pixels for a virtualized table, or `auto` to measure each row's natural height.
   * Unset, a table with `virtualized` takes 40, or 32 at size `sm`, and one that virtualizes by
   * itself measures its rows.
   */
  rowHeight?: number | 'auto' | undefined;
  /**
   * The height a virtualized table that measures its rows gives a row until it is measured, and the
   * height of its header rows. Defaults to 40, or 32 at size `sm`.
   */
  estimatedRowHeight?: number | undefined;
  /** Receives the handle that reveals and focuses rows and cells by row id, drawn or not. */
  handleRef?: Ref<TableHandle> | undefined;
}

const virtualRowHeights: Readonly<Record<TableSize, number>> = { md: 40, sm: 32 };

/** A virtualized table's row height, or its estimate when it measures rows (UIC-TABLE-7.5). */
function readRowHeight({
  rowHeight,
  estimatedRowHeight,
  virtualized,
  size,
}: Pick<TableProps<TableRow>, 'rowHeight' | 'estimatedRowHeight' | 'virtualized'> & {
  size: TableSize;
}) {
  const measuresRows = measuresTableRows({ rowHeight, virtualized });
  const fixed = rowHeight === 'auto' ? undefined : rowHeight;
  const height = readSizeProp(
    measuresRows ? estimatedRowHeight : fixed,
    virtualRowHeights[size],
    measuresRows ? 'Table estimatedRowHeight' : 'Table rowHeight',
  );
  return { height, measuresRows };
}

type TableGridElementOptions<T extends TableRow> = Pick<
  TableProps<T>,
  'rows' | 'getChildRows' | 'columnGroups' | 'trailingContent'
> & { rowHeight: number };

/** What the header row shows, from the grid and the table's own props. */
function createHeaderModel<T extends TableRow>(
  grid: TableGrid<T>,
  options: TableGridElementOptions<T>,
  contentWidths: Readonly<Record<string, number>>,
): TableHeaderModel<T> {
  const { view } = grid;
  const values = view.filter.columns ?? {};
  return {
    widths: grid.widths.widths,
    contentWidths,
    onColumnResize: grid.widths.resizeColumn,
    onColumnResizeEnd: grid.widths.endColumnResize,
    onColumnResizeCancel: grid.widths.cancelColumnResize,
    widthsOwner: grid.widths.owner,
    groups: options.columnGroups ?? [],
    rowHeight: options.rowHeight,
    pinOffsets: grid.pinOffsets,
    onPinOffsets: grid.onPinOffsets,
    sort: view.sort.descriptors,
    isMultipleSort: view.sort.isMultiple,
    columnDrag: grid.columnReorder.drag,
    isFiltered: (column) => !isEmptyFilterValue(readOwn(values, column.id)),
    renderFilter: (column) =>
      column.filter ? (
        <TableColumnFilter
          column={column}
          label={getColumnText(column)}
          value={readOwn(values, column.id)}
          rows={options.rows}
          getChildRows={options.getChildRows}
          onChange={(value) => view.onFilterChange(setColumnFilter(view.filter, column.id, value))}
        />
      ) : null,
  };
}

function TableGridElement<T extends TableRow>({
  grid,
  drag,
  options,
  contentWidths,
}: {
  grid: TableGrid<T>;
  drag: ReturnType<typeof useCollectionDragAndDrop<TableGrid<T>['dragAndDrop']>>;
  options: TableGridElementOptions<T>;
  contentWidths: Readonly<Record<string, number>>;
}) {
  const { ariaProps, view, onRowAction, body, structure } = grid;
  const header = createHeaderModel(grid, options, contentWidths);
  const dragAndDropHooks = useOrderedDropKeys(useDragAndDrop<T>(drag.options).dragAndDropHooks);
  const gridRef = useKeptCollectionAttributes<HTMLTableElement>(ariaProps);
  return (
    <AriaTable
      {...ariaProps}
      // The table mounts afresh once, when reordering first turns on and brings drag hooks.
      key={String(drag.hasHooks)}
      ref={gridRef}
      {...hooks.slot('grid')}
      // A static table is a CSS grid of these tracks (UIC-TABLE-4.6); a virtualized one places its
      // cells itself from React Aria's measured widths.
      style={
        structure.isVirtualized
          ? undefined
          : measuredProperty(
              'table-columns',
              readGridTracks({
                structure,
                widths: header.widths,
                contentWidths: header.contentWidths,
                selectionWidth: selectionColumnWidth,
              }),
            )
      }
      treeColumn={structure.treeColumn === null ? undefined : toColumnKey(structure.treeColumn)}
      sortDescriptor={
        view.sort.descriptors[0] && {
          ...view.sort.descriptors[0],
          column: toColumnKey(String(view.sort.descriptors[0].column)),
        }
      }
      onSortChange={(descriptor) =>
        view.sort.onSortChange({ ...descriptor, column: fromColumnKey(descriptor.column) })
      }
      onRowAction={onRowAction}
      dragAndDropHooks={dragAndDropHooks}
    >
      <TableHeader structure={structure} model={header} />
      <TableBody {...body} />
      {(body.status === null && hasTableFooter(structure)) ||
      options.trailingContent !== undefined ? (
        <TableFooter
          structure={structure}
          rows={view.presentedRows}
          pinOffsets={grid.pinOffsets}
          trailingContent={options.trailingContent}
          showSummary={body.status === null}
        />
      ) : null}
    </AriaTable>
  );
}

/** The table itself, which `Table` memoizes. */
function TableElement<T extends TableRow>({
  size = 'md',
  stickyHeader,
  rowHeight,
  estimatedRowHeight,
  filterLabel,
  className,
  id,
  ref,
  handleRef,
  ...rest
}: TableProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const [dataAttributes, gridProps] = splitDataAttributes(rest);
  const grid = useTableGrid({ ...gridProps, rowHeight, stickyHeader });
  const { isVirtualized } = grid.structure;
  const { view } = grid;
  const { virtualized } = rest;
  const sizes = { rowHeight, estimatedRowHeight, virtualized, size };
  const { height, measuresRows } = readRowHeight(sizes);
  const reveal = useTableHandle(handleRef, { ...rest, virtualized: isVirtualized, grid, ref });
  const { ref: rootRef, widths: contentWidths } = useContentWidths(rest.columns, reveal.ref);
  const drag = useCollectionDragAndDrop(grid.dragAndDrop, grid.reordering !== null);
  const element = (
    <TableGridElement
      grid={grid}
      drag={drag}
      options={{ ...rest, rowHeight: height }}
      contentWidths={contentWidths}
    />
  );
  const label = rest['aria-label'];
  return (
    <div
      {...grid.rootProps}
      {...hooks.root({
        className,
        props: dataAttributes,
        data: {
          size,
          stickyHeader,
          virtualized: isVirtualized,
          measuredRows: isVirtualized && measuresRows,
          reordering: grid.reordering !== null,
        },
      })}
      id={id}
      ref={rootRef}
      aria-busy={grid.body.status === 'loading' || undefined}
    >
      <TableControls
        grid={grid}
        columns={rest.columns}
        search={rest.isFilterable ? (filterLabel ?? strings.filterRows) : null}
      />
      <TableScroll
        isVirtualized={isVirtualized}
        hasDragHooks={drag.hasHooks}
        layoutRef={reveal.layoutRef}
        rowHeight={height}
        measuresRows={measuresRows}
        hasGroupRow={hasGroupRow(rest.columnGroups ?? [])}
        widths={grid.widths}
        onFocusCapture={grid.onFocusCapture}
      >
        {element}
      </TableScroll>
      {view.pages ? (
        <Pagination
          className={hooks.slotClass('pagination')}
          aria-label={label ? strings.paginationOf(label) : undefined}
          pageCount={view.pages.pageCount}
          page={view.pages.page}
          onPageChange={view.pages.onPageChange}
        />
      ) : null}
    </div>
  );
}

/**
 * A data table on React Aria's Table: columns and rows as plain data with render callbacks;
 * sorting by one or several columns; a search box and column filters; row selection;
 * resizable, reorderable, hideable, pinned and grouped columns; row groups with
 * aggregates; nested and detail rows; cell editing; a summary row; row
 * reordering; pagination, loading more and virtualization; and loading, empty and error notices.
 *
 * Memoized: a parent render with the same props renders no row (UIC-TABLE-7.6), so `rows`,
 * `columns` and callbacks should keep their identity between renders.
 */
export const Table = memoizeCollection(TableElement);
