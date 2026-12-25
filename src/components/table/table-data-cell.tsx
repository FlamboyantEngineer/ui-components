'use client';

import { type CSSProperties, memo, type ReactNode, useSyncExternalStore } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import { Button as AriaButton, Cell, type CellRenderProps } from '../../primitives/index.js';
import { readOwn } from '../../utils/read-own.js';
import { DragHandle } from '../drag-handle/drag-handle.js';
import { useExpandGlyph } from '../expand-toggle/expand-toggle.js';
import { Icon } from '../icon/icon.js';
import { TableCellEditorView } from './table-cell-editor.js';
import { tableHooks as hooks } from './table-hooks.js';
import type { TableRowModel } from './table-row-model.js';
import { getCellValue, type TableColumn, type TableRow } from './table-rows.js';
import { renderCellElement } from './table-spanning-row.js';
import { getCellWrap, getColumnPin, getPinStyle, getRowHeaderColumns } from './table-structure.js';
import { isEditingCell } from './use-cell-editing.js';

/**
 * A cell's content: the column's `renderCell`, or its value as text. React Aria calls a cell's
 * children again on every change of the table's state, such as focus or selection moving, so the
 * content draws again only when the row or the column object changes.
 */
const TableCellContent = /* @__PURE__ */ memo(function TableCellContent({
  row,
  column,
}: {
  row: TableRow;
  column: TableColumn<TableRow>;
}): ReactNode {
  if (column.renderCell) return column.renderCell(row);
  const value = getCellValue(row, column);
  return typeof value === 'string' || typeof value === 'number' ? value : null;
});

/**
 * The expand button of a row with child or detail rows, named by React Aria after the row
 * (`Expand <row>`, `Collapse <row>`), or a spacer holding its place.
 */
export function TableExpandButton({
  hasChildItems,
  isExpanded,
}: {
  hasChildItems: boolean;
  isExpanded: boolean;
}) {
  const glyph = useExpandGlyph(isExpanded);
  if (!hasChildItems) return <span {...hooks.slot('expand-spacer')} aria-hidden="true" />;
  return (
    <AriaButton slot="chevron" className={hooks.slotClass('expand')}>
      <Icon icon={glyph} size="sm" />
    </AriaButton>
  );
}

/**
 * Whether a column's cells can hold a control that takes focus: drawn content or an editor. Its
 * other cells are text and skip the cell element that hands focus from a control to the grid. A
 * column that sets `allowsEditing`, even to false, keeps the element, so turning editing off keeps
 * the cells mounted.
 */
function canHoldControls(column: TableColumn<never>): boolean {
  return (
    column.renderCell !== undefined ||
    column.renderEditor !== undefined ||
    column.allowsEditing !== undefined
  );
}

/** Whether this cell is the one being edited, read again only when the edited cell changes. */
function useIsEditingCell<T extends TableRow>(
  model: TableRowModel<T>,
  row: T,
  columnId: string,
): boolean {
  const { cell } = model.editing;
  const read = () => isEditingCell(cell.get(), row, columnId);
  return useSyncExternalStore(cell.subscribe, read, read);
}

/**
 * The name of a row header cell that holds a drag handle or an expand button beside its text. React
 * Aria names the row, its checkbox and those controls after the cell, whose own name keeps the
 * words of the controls out of theirs. Drawn content names itself.
 */
function getCellName<T extends TableRow>(row: T, column: TableColumn<T>): string | undefined {
  if (column.renderCell) return undefined;
  const value = getCellValue(row, column);
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

/** One data cell with its value or editor and any drag handle or expand button. */
export function TableDataCell<T extends TableRow>(props: {
  row: T;
  column: TableColumn<T>;
  isFirst: boolean;
  model: TableRowModel<T>;
}) {
  const { row, column, isFirst, model } = props;
  const pin = getColumnPin(model.structure, column);
  const pinStyle = getPinStyle(pin, readOwn(model.pinOffsets, column.id));
  const isTree = model.structure.treeColumn === column.id;
  const isEditing = useIsEditingCell(model, row, column.id);
  const style = isTree
    ? ({ level }: CellRenderProps): CSSProperties => ({
        ...pinStyle,
        ...measuredProperty('table-level', String(level)),
      })
    : pinStyle;
  const hasHandle =
    model.isReorderable && isFirst && (!model.hideFixedHandles || model.isMovable(row));
  const hasControls = hasHandle || isTree;
  const isRowHeader = getRowHeaderColumns(model.structure.columns).includes(column);
  const name = hasControls && isRowHeader && !isEditing ? getCellName(row, column) : undefined;
  // Plain content is one element made here, so React skips it when React Aria draws the cell again.
  const content = isEditing ? (
    <TableCellEditorView row={row} column={column} editing={model.editing} />
  ) : (
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the cell renders its own column, which the table typed for its rows
    <TableCellContent row={row} column={column as TableColumn<TableRow>} />
  );
  return (
    <Cell
      style={style}
      render={
        name || canHoldControls(column)
          ? renderCellElement(
              model.structure.isVirtualized,
              name ? { 'aria-label': name } : undefined,
            )
          : undefined
      }
      {...hooks.slot('cell', {
        kind: 'data',
        align: column.align ?? 'start',
        wrap: getCellWrap(model.structure, column),
        column: column.id,
        pinned: pin,
        editing: isEditing,
      })}
    >
      {hasControls
        ? (values) => (
            <>
              {hasHandle ? (
                <DragHandle
                  className={hooks.slotClass('drag-handle')}
                  isDisabled={!model.isMovable(row)}
                />
              ) : null}
              {isTree ? <TableExpandButton {...values} /> : null}
              {content}
            </>
          )
        : content}
    </Cell>
  );
}
