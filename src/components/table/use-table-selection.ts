'use client';

import { useMemo } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { CollectionSelectionProps } from '../../core/events.js';
import type { Key, Selection } from '../../core/props.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import { useModeSelection } from '../../utils/use-held-selection.js';
import { useKeySelection, useKeySet } from '../../utils/use-key-set.js';
import { walkTree } from '../../utils/walk-tree.js';
import type { TableRow } from './table-rows.js';
import type { TableNode } from './table-tree.js';

/** The rows a table selects, and the rows its writes may not touch. */
export interface TableSelection<T> {
  selection: Selection;
  setSelection: (selection: Selection) => void;
  /** The selected rows the table presents across pages, nested rows included, in order. */
  selectedRows: readonly T[];
  isRowDisabled: (row: T) => boolean;
  disabledKeys: ReadonlySet<Key>;
}

/** Whether some row the table presents, on any page, is enabled, so that "all" selects something. */
export function useHasSelectableRow<T extends TableRow>(
  presented: readonly TableNode<T>[],
  disabledKeys: ReadonlySet<Key>,
): boolean {
  return useMemo(() => {
    if (disabledKeys.size === 0) return presented.length > 0;
    for (const { row } of walkTree(presented, (node) => node.children)) {
      if (!disabledKeys.has(row.id)) return true;
    }
    return false;
  }, [presented, disabledKeys]);
}

function toSelection(keys: Iterable<Key> | 'all' | undefined): Selection | undefined {
  if (keys === undefined) return undefined;
  if (keys === 'all') return 'all';
  return keys instanceof Set ? keys : new Set(materializeIterator(keys));
}

/**
 * Unticking one row of an `all` selection keeps the other enabled rows across every page.
 */
export function useTableSelection<T extends TableRow>(
  options: Pick<
    CollectionSelectionProps,
    'selectionMode' | 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange' | 'disabledKeys'
  >,
  presented: readonly TableNode<T>[],
): TableSelection<T> {
  const controlled = useKeySelection(options.selectedKeys);
  const [held, setSelection] = useControllableState(
    controlled,
    toSelection(options.defaultSelectedKeys) ?? new Set<Key>(),
    options.onSelectionChange,
  );
  const selection = useModeSelection(held, options.selectionMode);
  const disabled = useKeySet(options.disabledKeys ?? []);
  const isRowDisabled = useMemo(() => (row: T) => disabled.has(row.id), [disabled]);
  const selectedRows = useMemo(() => {
    const keys = selection === 'all' ? null : selection;
    const rows: T[] = [];
    if (keys?.size === 0) return rows;
    for (const { row } of walkTree(presented, (node) => node.children)) {
      if (!isRowDisabled(row) && (!keys || keys.has(row.id))) rows.push(row);
    }
    return rows;
  }, [presented, selection, isRowDisabled]);
  // Event selections carry the primitive's Shift-selection anchor at the collection boundary.
  const collectionSelection =
    selection === held && options.selectedKeys instanceof Set ? options.selectedKeys : selection;
  return {
    selection: collectionSelection,
    setSelection,
    selectedRows,
    isRowDisabled,
    disabledKeys: disabled,
  };
}
