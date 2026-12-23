'use client';

// The states that change one row at a time (current row, mixed selection, renaming, loading), kept
// out of the rows' render function so a change renders only the rows whose answer changes
// (specs/TREE.md, UIC-TREE-4.7).
import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import type { Key } from '../../core/props.js';
import type { TreeExpansionMenu } from './use-tree-expansion-menu.js';
import type { TreeLoads } from './use-tree-loads.js';
import type { TreeRename } from './use-tree-rename.js';

/** What each row reads about itself from the tree. */
interface TreeRowStates<T> {
  currentKey: Key | null | undefined;
  /** Whether a row holds some but not all selected descendants. */
  isIndeterminate: (key: Key) => boolean;
  /** In-place renaming, while the owner takes renames. */
  rename: TreeRename<T> | null;
  /** Loading children on demand, while the owner loads them. */
  loads: TreeLoads | null;
  /** Whether reordering may move a row, while the tree reorders. */
  canMove: ((key: Key) => boolean) | undefined;
  /** Expand all and Collapse all, while the tree offers them. */
  expansionMenu: TreeExpansionMenu | null;
}

/** The latest row states, which rows subscribe to and read through `useTreeRowState`. */
export interface TreeRowStore<T> {
  read: () => TreeRowStates<T>;
  subscribe: (listener: () => void) => () => void;
}

/**
 * One store for the tree's lifetime, given the latest row states after each commit; subscribed
 * rows whose answer changed render again before the browser paints.
 */
export function useTreeRowStore<T>(states: TreeRowStates<T>): TreeRowStore<T> {
  const [store] = useState(() => {
    let current = states;
    const listeners = new Set<() => void>();
    return {
      read: () => current,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      write: (next: TreeRowStates<T>) => {
        current = next;
        for (const listener of listeners) listener();
      },
    };
  });
  const { currentKey, isIndeterminate, rename, loads, canMove, expansionMenu } = states;
  useLayoutEffect(() => {
    store.write({ currentKey, isIndeterminate, rename, loads, canMove, expansionMenu });
  }, [store, currentKey, isIndeterminate, rename, loads, canMove, expansionMenu]);
  return store;
}

/**
 * One row's answer from the row states, read again when the states change. A server render and
 * hydration read the same states: the store starts with the first render's states.
 */
export function useTreeRowState<T, A>(
  store: TreeRowStore<T>,
  select: (states: TreeRowStates<T>) => A,
): A {
  const read = () => select(store.read());
  return useSyncExternalStore(store.subscribe, read, read);
}

/** Whether reordering may move the row now: a row with its name field open never drags. */
export function isRowMovable<T>(states: TreeRowStates<T>, key: Key): boolean {
  return key !== states.rename?.editingKey && (states.canMove?.(key) ?? false);
}

/** Whether `key` is the tree's current row. */
export function isCurrentRow(currentKey: Key | null | undefined, key: Key): boolean {
  return currentKey !== null && currentKey !== undefined && key === currentKey;
}
