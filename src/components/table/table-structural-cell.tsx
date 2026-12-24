'use client';

// What the data, group and summary rows of a table share about their cells.

import type { ReactNode } from 'react';
import { Cell } from '../../primitives/index.js';
import { readOwn } from '../../utils/read-own.js';
import { tableHooks as hooks } from './table-hooks.js';
import type { TableColumn } from './table-rows.js';
import type { renderCellElement } from './table-spanning-row.js';
import {
  actionsColumnId,
  getCellWrap,
  getColumnPin,
  getPinStyle,
  selectionColumnId,
  type TableStructure,
} from './table-structure.js';
import type { TablePinOffsets } from './use-pinned-offsets.js';

type CellSlot = 'cell' | 'aggregate-cell' | 'footer-cell';

interface CellPlace<T> {
  structure: TableStructure<T>;
  pinOffsets: TablePinOffsets;
}

/** A row's cell under the selection or actions column. */
export function TableEdgeCell<T>({
  kind,
  slot,
  structure,
  pinOffsets,
  render,
  children,
}: CellPlace<T> & {
  kind: 'selection' | 'actions';
  slot: CellSlot;
  render?: ReturnType<typeof renderCellElement> | undefined;
  children?: ReactNode;
}) {
  const pin = getColumnPin(structure, kind);
  const columnId = kind === 'selection' ? selectionColumnId : actionsColumnId;
  return (
    <Cell
      style={getPinStyle(pin, readOwn(pinOffsets, columnId))}
      render={render}
      {...hooks.slot(slot, { kind, pinned: pin })}
    >
      {children}
    </Cell>
  );
}

/** The style and hooks of a structural row's cell under a data column. */
export function getColumnCellProps<T>(
  slot: CellSlot,
  { structure, column, pinOffsets }: CellPlace<T> & { column: TableColumn<T> },
) {
  const pin = getColumnPin(structure, column);
  return {
    style: getPinStyle(pin, readOwn(pinOffsets, column.id)),
    ...hooks.slot(slot, {
      kind: 'data',
      align: column.align ?? 'start',
      wrap: getCellWrap(structure, column),
      column: column.id,
      pinned: pin,
    }),
  };
}
