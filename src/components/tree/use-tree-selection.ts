'use client';

// Selection that cascades through a tree: a row's selection reaches its loaded descendants, and a
// row follows its children, all selected or not.

import { useCallback, useMemo, useState } from 'react';
import { useControlledHandover } from '../../core/controllable-state.js';
import type { Key, Selection } from '../../core/props.js';
import { mapTree } from '../../utils/map-tree.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import { useModeSelection } from '../../utils/use-held-selection.js';
import { useKeySelection } from '../../utils/use-key-set.js';
import { walkTree } from '../../utils/walk-tree.js';
import type { TreeItemData, TreeProps } from './tree-props.js';

interface TreeSelectionOptions<T extends TreeItemData> extends Pick<
  TreeProps<T>,
  | 'selectedKeys'
  | 'defaultSelectedKeys'
  | 'onSelectionChange'
  | 'selectionPropagation'
  | 'selectionMode'
> {
  items: readonly T[];
  getChildren: (item: T) => readonly T[] | undefined;
  disabledKeys: Iterable<Key> | undefined;
  /** The rows a filter shows, while one hides others: selecting all selects these. */
  shown?: { items: readonly T[]; getChildren: (item: T) => readonly T[] | undefined } | null;
}

/** The selection props to hand React Aria's tree, and the rows holding a partial selection. */
export interface TreeSelection {
  props: Pick<
    TreeProps<TreeItemData>,
    'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange'
  >;
  /** Whether a row is not selected while some of its descendants are. */
  isIndeterminate: (key: Key) => boolean;
}

interface Cascade<T> {
  getChildren: (item: T) => readonly T[] | undefined;
  disabled: ReadonlySet<Key>;
}

const noKeys: ReadonlySet<Key> = new Set();

/** Every enabled row at or below `items`, those under a disabled row included. */
function collectKeys<T extends TreeItemData>(items: readonly T[], cascade: Cascade<T>): Key[] {
  const keys: Key[] = [];
  for (const item of walkTree(items, cascade.getChildren)) {
    if (!cascade.disabled.has(item.id)) keys.push(item.id);
  }
  return keys;
}

function toKeySet<T extends TreeItemData>(
  selection: Selection,
  { items, cascade }: { items: readonly T[]; cascade: Cascade<T> },
): ReadonlySet<Key> {
  return selection === 'all' ? new Set(collectKeys(items, cascade)) : selection;
}

/**
 * What selecting all selects while a filter hides rows: the shown, enabled rows, beside the rows
 * selected already. React Aria reports `'all'`, which would reach the rows the reader never saw.
 */
function selectShown<T extends TreeItemData>(
  previous: 'all' | Iterable<Key>,
  {
    shown,
    disabled,
  }: { shown: NonNullable<TreeSelectionOptions<T>['shown']>; disabled: ReadonlySet<Key> },
): Set<Key> {
  const result = new Set<Key>(previous === 'all' ? [] : materializeIterator(previous));
  for (const item of walkTree(shown.items, shown.getChildren)) {
    if (!disabled.has(item.id)) result.add(item.id);
  }
  return result;
}

/**
 * The keys with the loaded, enabled descendants of every selected row, so children that load under
 * a selected branch arrive selected. The same set when it already holds them.
 */
function withDescendants<T extends TreeItemData>(
  items: readonly T[],
  { keys, cascade }: { keys: ReadonlySet<Key>; cascade: Cascade<T> },
): ReadonlySet<Key> {
  if (keys.size === 0) return keys;
  let result: Set<Key> | null = null;
  // A selected row's subtree is taken whole, so the walk need not go below it.
  const isChosen = (item: T) => keys.has(item.id) && !cascade.disabled.has(item.id);
  const getChildren = (item: T) => (isChosen(item) ? undefined : cascade.getChildren(item));
  for (const item of walkTree(items, getChildren)) {
    if (!isChosen(item)) continue;
    for (const key of collectKeys(cascade.getChildren(item) ?? [], cascade)) {
      if (keys.has(key)) continue;
      result ??= new Set(keys);
      result.add(key);
    }
  }
  return result ?? keys;
}

/** Selects or deselects the descendants of rows whose own selection changed. */
function pushDown<T extends TreeItemData>(
  items: readonly T[],
  context: { previous: ReadonlySet<Key>; result: Set<Key>; cascade: Cascade<T> },
): void {
  const { previous, result, cascade } = context;
  const getChildren = (item: T) =>
    result.has(item.id) === previous.has(item.id) ? cascade.getChildren(item) : undefined;
  for (const item of walkTree(items, getChildren)) {
    const isSelected = result.has(item.id);
    if (isSelected === previous.has(item.id)) continue;
    for (const key of collectKeys(cascade.getChildren(item) ?? [], cascade)) {
      if (isSelected) result.add(key);
      else result.delete(key);
    }
  }
}

/**
 * Selects each row whose enabled children are all selected, and deselects the others. A disabled
 * child stands for the enabled rows below it, and counts for nothing without any.
 */
function pullUp<T extends TreeItemData>(
  items: readonly T[],
  result: Set<Key>,
  cascade: Cascade<T>,
): void {
  mapTree(items, cascade.getChildren, (item, children: boolean[]) => {
    const isDisabled = cascade.disabled.has(item.id);
    if (children.length === 0) return isDisabled ? null : result.has(item.id);
    const isWhole = children.every(Boolean);
    if (isDisabled) return isWhole;
    if (isWhole) result.add(item.id);
    else result.delete(item.id);
    return isWhole;
  });
}

/** Rows that are not selected while a descendant is. */
function findIndeterminate<T extends TreeItemData>(
  items: readonly T[],
  { selected, cascade }: { selected: ReadonlySet<Key>; cascade: Cascade<T> },
): ReadonlySet<Key> {
  const found = new Set<Key>();
  if (selected.size === 0) return found;
  mapTree(items, cascade.getChildren, (item, children: boolean[]) => {
    const below = children.some(Boolean);
    if (below && !selected.has(item.id)) found.add(item.id);
    return below || selected.has(item.id);
  });
  return found;
}

/**
 * The selection, held by the tree unless controlled, so React Aria's tree mounting afresh keeps
 * it. With `selectionPropagation` in multiple selection it is also cascaded: a row whose selection
 * changes takes its loaded, enabled descendants along, and then each branch is selected exactly
 * when all its enabled children are, a disabled child standing for the enabled rows below it.
 */
export function useTreeSelection<T extends TreeItemData>(
  options: TreeSelectionOptions<T>,
): TreeSelection {
  const { items, getChildren, disabledKeys, selectionMode, shown } = options;
  const { selectedKeys, defaultSelectedKeys, onSelectionChange } = options;
  // A single selection holds one row, so it never cascades.
  const isPropagating = options.selectionPropagation === true && selectionMode === 'multiple';
  const [own, setOwn] = useState<Selection>(() =>
    defaultSelectedKeys === 'all' ? 'all' : new Set(materializeIterator(defaultSelectedKeys ?? [])),
  );
  const cascade = useMemo(
    () => ({ getChildren, disabled: new Set<Key>(disabledKeys ?? []) }),
    [getChildren, disabledKeys],
  );
  const controlled = useKeySelection(selectedKeys);
  useControlledHandover(controlled, setOwn);
  const current = useModeSelection(controlled ?? own, selectionMode);
  const selected = useMemo(
    () =>
      isPropagating
        ? withDescendants(items, {
            keys: toKeySet(current, { items, cascade }),
            cascade,
          })
        : noKeys,
    [isPropagating, current, items, cascade],
  );
  const indeterminate = useMemo(
    () => (isPropagating ? findIndeterminate(items, { selected, cascade }) : noKeys),
    [isPropagating, items, selected, cascade],
  );
  const isIndeterminate = useCallback((key: Key) => indeterminate.has(key), [indeterminate]);
  if (!isPropagating) {
    // Held here, not by React Aria, so the tree mounting afresh keeps an uncontrolled selection.
    return {
      props: {
        // React Aria's own set, handed back by the host, carries the anchor of a range selection.
        selectedKeys: current === controlled ? selectedKeys : current,
        onSelectionChange(selection) {
          const next =
            selection === 'all' && shown
              ? selectShown(current, { shown, disabled: cascade.disabled })
              : selection;
          if (selectedKeys === undefined) setOwn(next);
          onSelectionChange?.(next);
        },
      },
      isIndeterminate,
    };
  }
  return {
    props: {
      selectedKeys: selected,
      onSelectionChange(next) {
        // Selecting all under a filter selects the shown rows alone: no cascade down to the rows
        // it hides, and each shown branch then follows its children.
        const result =
          next === 'all' && shown
            ? selectShown(selected, { shown, disabled: cascade.disabled })
            : new Set(toKeySet(next, { items, cascade }));
        if (next !== 'all' || !shown) pushDown(items, { previous: selected, result, cascade });
        pullUp(items, result, cascade);
        if (selectedKeys === undefined) setOwn(result);
        onSelectionChange?.(result);
      },
    },
    isIndeterminate,
  };
}
