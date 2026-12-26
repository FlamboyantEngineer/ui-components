'use client';

// The cell element every table cell renders, and the full-width rows whose one cell spans every
// column: detail rows and the notice row.

import { type FocusEvent, type JSX, type ReactNode, useContext, useId } from 'react';
import type { Key } from '../../core/props.js';
import { Cell, type CellRenderProps, Row, TableStateContext } from '../../primitives/index.js';
import { keepTextControlKeys } from '../../utils/text-control-keys.js';

type CellElementProps = JSX.IntrinsicElements['td' | 'div'];

/**
 * A cell's element. A control inside the cell that takes focus makes the cell the grid's focused
 * cell, so the grid keeps focus on the control. React Aria skips that while focus is visible, and
 * then moves focus back to the row or cell it focused last, or to the first row.
 */
function TableCellElement({
  props,
  cellKey,
  isVirtualized,
}: {
  props: CellElementProps;
  cellKey: CellRenderProps['id'];
  isVirtualized: boolean;
}) {
  const state = useContext(TableStateContext);
  const onFocus = (event: FocusEvent<HTMLTableCellElement & HTMLDivElement>) => {
    const cell = event.currentTarget;
    if (cellKey !== undefined && event.target !== cell && cell.contains(event.target)) {
      state?.selectionManager.setFocusedKey(cellKey);
    }
    props.onFocus?.(event);
  };
  // A text control in the cell keeps its caret keys from the grid's navigation and typeahead.
  const keyed = keepTextControlKeys(props);
  return isVirtualized ? (
    <div {...keyed} onFocus={onFocus} />
  ) : (
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria hands cell props for the td this branch renders
    <td {...(keyed as JSX.IntrinsicElements['td'])} onFocus={onFocus} />
  );
}

/** Renders a cell's element, with its own `id` or `aria-label` where given. */
export function renderCellElement(
  isVirtualized: boolean,
  own?: { id?: string | undefined; 'aria-label'?: string | undefined },
) {
  return (props: CellElementProps, { id }: { id?: Key | undefined }) => (
    <TableCellElement
      props={own ? { ...props, ...own } : props}
      cellKey={id}
      isVirtualized={isVirtualized}
    />
  );
}

type RowElementProps = JSX.IntrinsicElements['tr' | 'div'];

/** A row's element: a `div` in a virtualized table, else a `tr`. */
export function renderRowElement(isVirtualized: boolean, props: RowElementProps) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria hands row props for the tr this branch renders
  return isVirtualized ? <div {...props} /> : <tr {...(props as JSX.IntrinsicElements['tr'])} />;
}

/** A row element named by the element `labelId`. */
export function renderLabelledRow(isVirtualized: boolean, labelId: string) {
  return (props: RowElementProps) =>
    renderRowElement(isVirtualized, { ...props, 'aria-labelledby': labelId });
}

/**
 * A row element named by `name` itself, whichever of its cells are row headers: React Aria names a
 * row by its row header cells, which may be empty in a structural row.
 */
export function renderNamedRow(isVirtualized: boolean, name: string) {
  return ({ 'aria-labelledby': _labelledBy, ...props }: RowElementProps) =>
    renderRowElement(isVirtualized, { ...props, 'aria-label': name });
}

interface TableSpanningRowProps {
  id: string;
  textValue: string;
  isVirtualized: boolean;
  colSpan: number;
  /** The row's hook class and data attributes. */
  rowHooks: object;
  cellClassName: string;
  children: ReactNode;
}

/**
 * A focusable, never selectable row whose one cell spans every column. React Aria names a row by
 * its row header cells, which this row does not render, so the row is named by its cell instead.
 */
export function TableSpanningRow(props: TableSpanningRowProps) {
  const cellId = useId();
  return (
    <Row
      id={props.id}
      textValue={props.textValue}
      isDisabled
      disabledBehavior="selection"
      render={renderLabelledRow(props.isVirtualized, cellId)}
      {...props.rowHooks}
    >
      <Cell
        colSpan={props.colSpan}
        className={props.cellClassName}
        render={renderCellElement(props.isVirtualized, { id: cellId })}
      >
        {props.children}
      </Cell>
    </Row>
  );
}
