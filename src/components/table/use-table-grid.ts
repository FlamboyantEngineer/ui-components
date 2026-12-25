'use client';

import { type FocusEventHandler, type ReactNode, useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, planningStrings } from '../../core/strings/index.js';
import { mergeProps } from '../../utils/merge-props.js';
import { useLatest } from '../../utils/use-latest.js';
import type { CollectionDragAndDropOptions } from '../../utils/use-reorder-drag-and-drop.js';
import type { TableProps } from './table.js';
import { createTableAriaKeys, createTableRowAction, useTableKeyIndex } from './table-aria-keys.js';
import type { TableBodyProps, TableStatus } from './table-body.js';
import { listVisibleRows } from './table-groups.js';
import { pickAriaProps, type TableAriaProps } from './table-props.js';
import { resolveGroupReorder } from './table-reorder-groups.js';
import type { TableColumn, TableRow } from './table-rows.js';
import type { TableStructure } from './table-structure.js';
import { useClientVirtualized } from './table-virtualization.js';
import { useCellEditing } from './use-cell-editing.js';
import { type ColumnLayout, useColumnLayout } from './use-column-layout.js';
import { type ColumnReorder, useColumnReorder } from './use-column-reorder.js';
import { useColumnWidths } from './use-column-widths.js';
import { type TablePinOffsets, usePinnedOffsets } from './use-pinned-offsets.js';
import { useRecordedEdits } from './use-recorded-edits.js';
import { useTableGrouping } from './use-table-grouping.js';
import { useRowModel } from './use-table-model.js';
import { type TableReorder, useTableReorder } from './use-table-reorder.js';
import { type TableRowsView, useTableRows } from './use-table-rows.js';
import { useHasSelectableRow, useTableSelection } from './use-table-selection.js';

/** The props that shape the grid; the root's presentation is the table's own. */
export type TableGridOptions<T extends TableRow> = Omit<
  TableProps<T>,
  'size' | 'estimatedRowHeight' | 'filterLabel' | 'className' | 'id'
>;

/** What the table renders from. */
export interface TableGrid<T> {
  /** React Aria's table props, with the selected and expanded keys the table holds. */
  ariaProps: TableAriaProps & ReturnType<typeof createTableAriaKeys>;
  view: TableRowsView<T>;
  /** Data rows on the current page, with pins and expanded descendants. */
  visibleRows: readonly T[];
  structure: TableStructure<T>;
  layout: ColumnLayout<T>;
  widths: ReturnType<typeof useColumnWidths>;
  reordering: TableReorder<T> | null;
  /** The grid's drag and drop options, built whether or not the table reorders. */
  dragAndDrop: CollectionDragAndDropOptions;
  columnReorder: ColumnReorder;
  pinOffsets: TablePinOffsets;
  /** Takes the pinned offsets the header measures. */
  onPinOffsets: (offsets: TablePinOffsets) => void;
  /** Takes the offsets the header measures for pinned rows, or null while none sticks. */
  onRowOffsets: ((offsets: TablePinOffsets) => void) | null;
  onRowAction: ((key: Key) => void) | undefined;
  /** Whether the select-all checkbox has a row to select (UIC-TABLE-3.1). */
  canSelectAll: boolean;
  body: TableBodyProps<T>;
  /** Tells the table where focus is, so that crossing the threshold waits (UIC-TABLE-7.3). */
  onFocusCapture: FocusEventHandler;
  /** Handlers for the table root from every feature in use. */
  rootProps: object;
}

type StatusProps = Pick<
  TableProps<TableRow>,
  'errorMessage' | 'loadingState' | 'loadingMessage' | 'emptyState'
>;

/**
 * The notice the body shows in place of its rows. While more rows load, an empty table shows the
 * loader row alone, not the empty notice (UIC-COLLECTIONS-1.2).
 */
function resolveStatus(props: StatusProps, isEmpty: boolean): TableStatus | null {
  if (props.errorMessage !== undefined && props.errorMessage !== null) return 'error';
  if (props.loadingState === 'loading') return 'loading';
  return isEmpty && props.loadingState !== 'loadingMore' ? 'empty' : null;
}

function useStatusMessage(props: StatusProps, status: TableStatus | null): ReactNode {
  const strings = useText(commonStrings, contentStrings, planningStrings);
  if (status === 'error') return props.errorMessage;
  if (status === 'loading') return props.loadingMessage ?? strings.loading;
  if (status === null) return null;
  return props.emptyState ?? strings.noResults;
}

/** The data column holding expand buttons: the caller's, if drawn, else the first drawn column. */
function resolveTreeColumn<T>(
  columns: readonly TableColumn<T>[],
  requested: Key | undefined,
  isExpandable: boolean,
): string | null {
  const drawn = columns.find((column) => column.id === String(requested));
  if (drawn) return drawn.id;
  return isExpandable ? (columns[0]?.id ?? null) : null;
}

/** The columns the table draws around its data columns. React Aria needs a data column to name rows. */
function useStructure<T extends TableRow>(
  options: TableGridOptions<T>,
  columns: readonly TableColumn<T>[],
  { isGrouped, isVirtualized }: { isGrouped: boolean; isVirtualized: boolean },
): TableStructure<T> {
  const { selectionMode, renderRowActions, actionsColumnWidth = 44 } = options;
  const { cellWrap = 'nowrap' } = options;
  const isExpandable =
    isGrouped || options.getChildRows !== undefined || options.renderRowDetail !== undefined;
  const treeColumn = resolveTreeColumn(columns, options.treeColumn, isExpandable);
  const hasColumns = columns.length > 0;
  const hasSelection = hasColumns && selectionMode === 'multiple';
  const hasActions = hasColumns && renderRowActions !== undefined;
  return useMemo(
    () => ({
      columns,
      hasSelection,
      hasActions,
      actionsColumnWidth,
      cellWrap,
      treeColumn,
      isVirtualized,
    }),
    [columns, hasSelection, hasActions, actionsColumnWidth, cellWrap, treeColumn, isVirtualized],
  );
}

/** The body's nodes: the pinned top rows, the current page's rows or groups, the pinned bottom rows. */
function useBodyNodes<T extends TableRow>(
  grouped: ReturnType<typeof useTableGrouping<T>>,
  { pinned }: TableRowsView<T>,
): ReturnType<typeof useTableGrouping<T>> {
  const nodes = useMemo(
    () =>
      pinned.top.length + pinned.bottom.length === 0
        ? grouped.nodes
        : [...pinned.top, ...grouped.nodes, ...pinned.bottom],
    [grouped.nodes, pinned],
  );
  return nodes === grouped.nodes ? grouped : { ...grouped, nodes };
}

/** The rows the grid presents: those of the current page outside collapsed groups and parents. */
function useVisibleRows<T extends TableRow>(grouped: ReturnType<typeof useTableGrouping<T>>): T[] {
  const { nodes, expansion } = grouped;
  return useMemo(
    () => listVisibleRows(nodes, expansion.expandedKeys),
    [nodes, expansion.expandedKeys],
  );
}

/** Keeps row-model inputs stable until the visible groups or their move policy change. */
function useGroupReorder<T extends TableRow>(
  { reorder }: TableGridOptions<T>,
  { rows, sort: { descriptors, isControlled } }: TableRowsView<T>,
  { nodes, isGrouped, expansion: { expandedKeys } }: ReturnType<typeof useTableGrouping<T>>,
) {
  return useMemo(
    () =>
      resolveGroupReorder(
        { reorder },
        { rows, sort: { descriptors, isControlled } },
        { nodes, isGrouped, expansion: { expandedKeys } },
      ),
    [reorder, rows, descriptors, isControlled, nodes, isGrouped, expandedKeys],
  );
}

/** The root handlers of the features in use, merged so each sees every event. */
function mergeRootProps<T extends TableRow>(
  columns: readonly TableColumn<T>[],
  parts: {
    reordering: TableReorder<T> | null;
    sort: TableRowsView<T>['sort'];
    columnReorder: ColumnReorder;
    editingProps: object;
    historyProps: object;
  },
): object {
  const hasColumnMoves = columns.some((column) => column.allowsReordering);
  const hasEditing = columns.some((column) => column.allowsEditing);
  return mergeProps(
    parts.reordering?.rootProps ?? {},
    parts.sort.isMultiple ? parts.sort.rootProps : {},
    hasColumnMoves ? parts.columnReorder.rootProps : {},
    hasEditing ? parts.editingProps : {},
    parts.historyProps,
  );
}

/**
 * The current body and the caller's loading and retry controls. The controls keep one identity each
 * and call the caller's latest, and content that is not drawn is left out, so what a caller writes
 * inline draws no row again (UIC-TABLE-7.6).
 */
function useBody<T extends TableRow>(
  options: TableGridOptions<T>,
  parts: Pick<TableBodyProps<T>, 'nodes' | 'model' | 'status' | 'message'>,
): TableBodyProps<T> {
  const latest = useLatest(options);
  const [controls] = useState(() => ({
    onRetry: () => latest.current.onRetry?.(),
    onLoadMore: () => latest.current.onLoadMore?.(),
  }));
  const isLoadingMore = options.loadingState === 'loadingMore';
  return {
    ...parts,
    onRetry: options.onRetry && controls.onRetry,
    onLoadMore: options.onLoadMore && controls.onLoadMore,
    isLoadingMore,
    loadingMessage: isLoadingMore ? options.loadingMessage : undefined,
  };
}

/**
 * Cell editing over the visible rows and drawn columns, reporting through the
 * callbacks the edit history records.
 */
function useEditingParts<T extends TableRow>(
  options: TableGridOptions<T>,
  parts: { rows: readonly T[]; structure: TableStructure<T>; isRowDisabled: (row: T) => boolean },
) {
  const recorded = useRecordedEdits({ ...options, isRowDisabled: parts.isRowDisabled });
  const edited = { ...options, onCellsChange: recorded.onCellsChange };
  const editing = useCellEditing({
    ...edited,
    columns: parts.structure.columns,
    rows: parts.rows,
  });
  return { editing, historyProps: recorded.rootProps };
}

/** The column layout, and the widths a resize previews before it keeps them in the layout. */
function useColumnParts<T extends TableRow>(options: TableGridOptions<T>) {
  const layout = useColumnLayout(options);
  const widths = useColumnWidths({
    columns: options.columns,
    kept: layout.layout.widths,
    onKeep: layout.setWidths,
    persistKey: options.persistKey,
  });
  return { layout, widths };
}

/**
 * Derives everything the grid renders: the rows of the current page under their groups, the drawn
 * columns and their layout, the notice, selection, reordering, editing, pinned
 * offsets and the root's handlers.
 */
export function useTableGrid<T extends TableRow>(options: TableGridOptions<T>): TableGrid<T> {
  const { columns, onRowAction } = options;
  const { layout, widths } = useColumnParts(options);
  const view = useTableRows(options);
  const grouped = useTableGrouping(options, view);
  const selection = useTableSelection(options, view.presentedNodes);
  const keyIndex = useTableKeyIndex(options.rows, options.getChildRows, onRowAction !== undefined);
  const { isRowDisabled } = selection;
  const reorderView = useGroupReorder(options, view, grouped);
  const movable = { topLevelRows: view.pinned.rest, columns: layout.visibleColumns };
  const reordering = useTableReorder({ ...reorderView, ...movable, isRowDisabled });
  const body = useBodyNodes(grouped, view);
  const { isGrouped } = grouped;
  const drawn = useClientVirtualized(options, view.nodes, body.nodes);
  const { isVirtualized } = drawn;
  const structure = useStructure(options, layout.visibleColumns, { isGrouped, isVirtualized });
  const visibleRows = useVisibleRows<T>(body);
  const { editing, historyProps } = useEditingParts(
    { ...options, disabledKeys: selection.disabledKeys },
    { rows: visibleRows, structure, isRowDisabled },
  );
  const columnReorder = useColumnReorder({
    columns: layout.visibleColumns,
    moveColumn: layout.moveColumn,
  });
  const hasPins = !structure.isVirtualized && structure.columns.some((column) => column.pin);
  const pinned = usePinnedOffsets(hasPins);
  const hasPinnedRows =
    !structure.isVirtualized && view.pinned.top.length + view.pinned.bottom.length > 0;
  const rowPins = usePinnedOffsets(hasPinnedRows);
  const status = resolveStatus(options, body.nodes.length === 0);
  const message = useStatusMessage(options, status);
  const hasSelectableRow = useHasSelectableRow(view.presentedNodes, selection.disabledKeys);
  const canSelectAll = status === null && hasSelectableRow;
  const activeReordering = reorderView.reorder ? reordering : null;
  const model = useRowModel(options, {
    structure,
    status,
    reordering,
    isReorderable: activeReordering !== null,
    hideFixedHandles: reorderView.groupKeys !== undefined,
    pinOffsets: pinned.offsets,
    rowOffsets: rowPins.offsets,
    editing,
  });
  return {
    ariaProps: {
      ...pickAriaProps(options),
      ...createTableAriaKeys({
        selection,
        drawnRows: visibleRows,
        expansion: grouped.expansion,
        disabledKeys: selection.disabledKeys,
        canSelectAll,
      }),
    },
    canSelectAll,
    view,
    visibleRows,
    structure,
    layout,
    widths,
    reordering: activeReordering,
    dragAndDrop: reordering.dragAndDrop,
    columnReorder,
    pinOffsets: pinned.offsets,
    onPinOffsets: pinned.report,
    onRowOffsets: hasPinnedRows ? rowPins.report : null,
    onRowAction: createTableRowAction(keyIndex, onRowAction),
    onFocusCapture: drawn.onFocusCapture,
    body: useBody(options, { nodes: drawn.nodes, model, status, message }),
    rootProps: mergeRootProps(columns, {
      reordering: activeReordering,
      sort: view.sort,
      columnReorder,
      editingProps: editing.rootProps,
      historyProps,
    }),
  };
}
