import type { ReactNode } from 'react';
import type { DragTrigger } from '../../core/props.js';
import type { ValueStore } from '../../utils/value-store.js';
import type { TableRowAttributes } from './table.js';
import type { TableGroup } from './table-groups.js';
import type { TableStructure } from './table-structure.js';
import type { CellEditing, TableEditingCell } from './use-cell-editing.js';
import type { TablePinOffsets } from './use-pinned-offsets.js';

/** Cell editing as the rows see it. */
interface TableRowEditing<T> extends Pick<
  CellEditing<T>,
  'commit' | 'cancel' | 'release' | 'dismiss' | 'attach'
> {
  cell: ValueStore<TableEditingCell | null>;
}

/** What every row and cell of a table renders from. */
export interface TableRowModel<T> {
  structure: TableStructure<T>;
  renderRowActions?: ((row: T) => ReactNode) | undefined;
  renderRowDetail?: ((row: T) => ReactNode) | undefined;
  getRowAttributes?: ((row: T) => TableRowAttributes) | undefined;
  /** Draws drag handles; `isMovable` tells which are enabled. */
  isReorderable: boolean;
  isMovable: (row: T) => boolean;
  /** Group-constrained moves show handles only for eligible rows. */
  hideFixedHandles?: boolean;
  dragTrigger: DragTrigger;
  pinOffsets: TablePinOffsets;
  /** Where a static table's pinned rows stick, and how a pinned row reports them. */
  rowPins: {
    /** Each pinned row's distance from its edge, by row collection key. */
    offsets: TablePinOffsets;
    /** The header and the summary stay in view, so pinned rows stick beside them. */
    hasStickyEdges: boolean;
    report: (offsets: TablePinOffsets) => void;
  };
  /**
   * Ending an edit, and the cell being edited in a store each cell subscribes to, so opening or
   * closing an editor renders those two cells and leaves the model, and every row, unchanged.
   */
  editing: TableRowEditing<T>;
  renderGroupLabel?: ((group: TableGroup<T>) => ReactNode) | undefined;
}
