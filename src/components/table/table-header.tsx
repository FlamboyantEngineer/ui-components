'use client';

import { memo, type ReactNode, useContext, useLayoutEffect, useRef } from 'react';
import { CheckGlyph, MinusGlyph } from '../../core/glyphs.js';
import type { SortDescriptor } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import {
  Checkbox as AriaCheckbox,
  Column,
  TableHeader as AriaTableHeader,
  TableStateContext,
} from '../../primitives/index.js';
import { createRecord } from '../../utils/create-record.js';
import { fromColumnKey } from '../../utils/from-collection-key.js';
import { readOwn } from '../../utils/read-own.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import { Icon } from '../icon/icon.js';
import { useScrollRegionHeaderRef } from '../scroll-region/scroll-region.js';
import { getColumnSizing, resolveColumnWidth, type TableColumnWidths } from './column-sizing.js';
import { DataColumn, type TableColumnHeaderState } from './table-column.js';
import type { TableColumnGroup } from './table-columns.js';
import { createGroupedHeader, hasGroupRow } from './table-group-header.js';
import { tableHooks as hooks } from './table-hooks.js';
import { PinnedRowsProbe } from './table-pinned-rows-probe.js';
import type { TableColumn, TableColumnPin } from './table-rows.js';
import {
  actionsColumnId,
  getColumnPin,
  getPinStyle,
  getRowHeaderColumns,
  selectionColumnId,
  type TableStructure,
} from './table-structure.js';
import type { TableColumnDrag } from './use-column-reorder.js';
import { computePinOffsets, type TablePinOffsets } from './use-pinned-offsets.js';

/** What the header row shows: widths, groups, pins, the sort, drops and filters. */
export interface TableHeaderModel<T> {
  widths: TableColumnWidths;
  contentWidths: Readonly<Record<string, number>>;
  /** Group headers drawn in a row above the column headers; empty draws none. */
  groups: readonly TableColumnGroup[];
  /** A virtualized table's row height, which its group header row takes. */
  rowHeight: number;
  pinOffsets: TablePinOffsets;
  /** Previews and then keeps a static table's column resize (UIC-TABLE-4.2). */
  onColumnResize: (id: string, width: number) => void;
  onColumnResizeEnd: (id: string, width: number) => void;
  onColumnResizeCancel: () => void;
  /** Who keeps the widths: a resize begun for another owner is cancelled (UIC-TABLE-4.2). */
  widthsOwner: object;
  /** Takes the pinned offsets the header measures. */
  onPinOffsets: (offsets: TablePinOffsets) => void;
  /** The header and the summary stay in view, so pinned rows stick beside them. */
  hasStickyEdges: boolean;
  /** Takes the offsets the header measures for pinned rows, or null while none sticks. */
  onRowOffsets: ((offsets: TablePinOffsets) => void) | null;
  /** Whether the select-all checkbox has a row to select. */
  canSelectAll: boolean;
  /** The sorted columns in priority order. */
  sort: readonly SortDescriptor[];
  /** Several columns can sort at once, so sorted headers show their priority. */
  isMultipleSort: boolean;
  /** The shared column drag, or null while no column reorders. */
  columnDrag: TableColumnDrag | null;
  /** The filter button of a filterable column, else null. */
  renderFilter: (column: TableColumn<T>) => ReactNode;
  isFiltered: (column: TableColumn<T>) => boolean;
}

interface TableHeaderProps<T> {
  structure: TableStructure<T>;
  model: TableHeaderModel<T>;
}

/** The selection column's width, in pixels. */
export const selectionColumnWidth = 44;

/** The pin of every drawn column, fixed ones included, by column key. */
function collectPins<T>(structure: TableStructure<T>): Record<string, TableColumnPin | undefined> {
  const pins = createRecord<TableColumnPin | undefined>();
  pins[selectionColumnId] = getColumnPin(structure, 'selection');
  pins[actionsColumnId] = getColumnPin(structure, 'actions');
  for (const column of structure.columns) pins[column.id] = getColumnPin(structure, column);
  return pins;
}

/**
 * Reports the pinned offsets of a static table, whose columns are CSS grid tracks: it measures the
 * drawn header cells after every render and whenever one of them resizes, so offsets follow the
 * container's CSS sizing as it changes.
 */
function GridPinnedOffsetsProbe({
  pins,
  onMeasure,
}: {
  pins: Readonly<Record<string, TableColumnPin | undefined>>;
  onMeasure: (offsets: TablePinOffsets) => void;
}) {
  const state = useContext(TableStateContext);
  const ref = useRef<HTMLSpanElement>(null);
  const findRow = () => ref.current?.closest('tr');
  const measure = () => {
    const row = findRow();
    if (!row) return;
    onMeasure(
      computePinOffsets(
        (state?.collection.columns ?? []).map((column, index) => {
          const key = String(fromColumnKey(column.key));
          return { key, width: row.cells[index]?.offsetWidth ?? 0, pin: readOwn(pins, key) };
        }),
      ),
    );
  };
  useLayoutEffect(measure);
  useResizeObserver(() => [...(findRow()?.cells ?? [])], measure);
  return <span ref={ref} hidden />;
}

function FixedColumn({
  id,
  kind,
  width,
  pin,
  pinOffset,
  children,
}: {
  id: string;
  kind: 'selection' | 'actions';
  width: number;
  pin: TableColumnPin | undefined;
  pinOffset: number | undefined;
  children: ReactNode;
}) {
  return (
    <Column
      id={id}
      width={width}
      minWidth={width}
      maxWidth={width}
      style={getPinStyle(pin, pinOffset)}
      {...hooks.slot('column', { kind, pinned: pin })}
    >
      {children}
    </Column>
  );
}

/** The selection checkbox of a row, or the select-all checkbox of the header. */
export function TableCheckbox({ isDisabled }: { isDisabled?: boolean }) {
  return (
    <AriaCheckbox
      slot="selection"
      className={hooks.slotClass('checkbox')}
      // Left out, it keeps what the row's own state says.
      {...(isDisabled ? { isDisabled } : {})}
    >
      {({ isSelected, isIndeterminate }) => {
        const glyph = isIndeterminate ? MinusGlyph : isSelected ? CheckGlyph : null;
        return (
          <span {...hooks.slot('checkbox-box')}>
            {glyph ? <Icon icon={glyph} size="sm" /> : null}
          </span>
        );
      }}
    </AriaCheckbox>
  );
}

/** What one data column header shows, from the header model. */
function getHeaderState<T>(
  column: TableColumn<T>,
  { structure, model }: TableHeaderProps<T>,
): TableColumnHeaderState {
  const pin = getColumnPin(structure, column);
  const sortIndex = model.sort.findIndex((descriptor) => descriptor.column === column.id);
  return {
    width: resolveColumnWidth(
      column,
      readOwn(model.widths, column.id),
      readOwn(model.contentWidths, column.id),
    ),
    sizing: getColumnSizing(column, readOwn(model.widths, column.id)),
    isVirtualized: structure.isVirtualized,
    isRowHeader: getRowHeaderColumns(structure.columns).includes(column),
    pin,
    pinOffset: pin ? readOwn(model.pinOffsets, column.id) : undefined,
    onResize: (width) => model.onColumnResize(column.id, width),
    onResizeEnd: (width) => model.onColumnResizeEnd(column.id, width),
    onResizeCancel: model.onColumnResizeCancel,
    widthsOwner: model.widthsOwner,
    sortDirection: model.sort[sortIndex]?.direction,
    sortPriority: model.isMultipleSort && sortIndex !== -1 ? sortIndex + 1 : undefined,
    drag: model.columnDrag,
    isFiltered: model.isFiltered(column),
    filter: model.renderFilter(column),
    probes: null,
  };
}

/** The header, which `TableHeader` memoizes. */
function TableHeaderElement<T>(props: TableHeaderProps<T>) {
  const strings = useText(commonStrings, contentStrings);
  const headerRef = useScrollRegionHeaderRef();
  const { structure, model } = props;
  const hasGroups = hasGroupRow(model.groups);
  const selectionPin = getColumnPin(structure, 'selection');
  const actionsPin = getColumnPin(structure, 'actions');
  const pins = collectPins(structure);
  // A virtualized table pins nothing (`getColumnPin`), so only a static table has probes.
  const probes = (
    <>
      {Object.values(pins).some(Boolean) ? (
        <GridPinnedOffsetsProbe pins={pins} onMeasure={model.onPinOffsets} />
      ) : null}
      {model.onRowOffsets ? (
        <PinnedRowsProbe hasStickyEdges={model.hasStickyEdges} onMeasure={model.onRowOffsets} />
      ) : null}
    </>
  );
  return (
    <AriaTableHeader
      ref={headerRef}
      {...hooks.slot('header')}
      render={hasGroups ? createGroupedHeader(props) : undefined}
    >
      {structure.hasSelection ? (
        <FixedColumn
          id={selectionColumnId}
          kind="selection"
          width={selectionColumnWidth}
          pin={selectionPin}
          pinOffset={readOwn(model.pinOffsets, selectionColumnId)}
        >
          <TableCheckbox isDisabled={!model.canSelectAll} />
        </FixedColumn>
      ) : null}
      {structure.columns.map((column, index) => (
        <DataColumn
          key={column.id}
          column={column}
          state={{ ...getHeaderState(column, props), probes: index === 0 ? probes : null }}
        />
      ))}
      {structure.hasActions ? (
        <FixedColumn
          id={actionsColumnId}
          kind="actions"
          width={structure.actionsColumnWidth}
          pin={actionsPin}
          pinOffset={readOwn(model.pinOffsets, actionsColumnId)}
        >
          <span {...hooks.slot('column-label')}>{strings.rowActions}</span>
        </FixedColumn>
      ) : null}
    </AriaTableHeader>
  );
}

/**
 * The header: an optional row of group headers, then the select-all checkbox, the data columns and
 * the actions column.
 * Memoized: a header drawn again gives React Aria a new collection, which draws every row again.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic parameter; the wrapped component keeps it
export const TableHeader = /* @__PURE__ */ memo(TableHeaderElement) as typeof TableHeaderElement;
