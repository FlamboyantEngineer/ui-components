'use client';

import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import type { Key } from '../../core/props.js';
import { readTreeChildren } from '../../utils/tree-reorder.js';
import { walkTree } from '../../utils/walk-tree.js';
import type { TreeItemData, TreeProps } from './tree-props.js';
import { type TreeLoads, useTreeLoads } from './use-tree-loads.js';

/** The tree's branches, for Expand all and Collapse all (UIC-TREE-3.10). */
export interface TreeBranches {
  /** Branches whose children are loaded: Expand all opens these. */
  loaded: readonly Key[];
  /** Every branch, loaded or not: Collapse all closes these. */
  all: readonly Key[];
}

type TreeIndex<T> = ReadonlyMap<Key, { item: T; children: readonly T[] | undefined }>;

function listBranches<T>(index: TreeIndex<T>, hasChildItems: ((item: T) => boolean) | undefined) {
  const loaded: Key[] = [];
  const all: Key[] = [];
  for (const [key, { item, children }] of index) {
    if (children?.length) loaded.push(key);
    if (children?.length || hasChildItems?.(item)) all.push(key);
  }
  return { loaded, all };
}

/**
 * One index supplies membership, branch eligibility, the branches the expansion menu changes and
 * the count for virtualization.
 */
export function useOwnerLoads<T extends TreeItemData>({
  items,
  getChildren = readTreeChildren,
  hasChildItems,
  onLoadChildren,
  expansionMenu = true,
}: TreeProps<T>) {
  const hasLoader = onLoadChildren !== undefined;
  const isIndexed = hasLoader || expansionMenu;
  const index = useMemo(() => {
    if (!isIndexed) return null;
    const rows = new Map<Key, { item: T; children: readonly T[] | undefined }>();
    for (const item of walkTree(items, (entry) => rows.get(entry.id)?.children)) {
      rows.set(item.id, { item, children: getChildren(item) });
    }
    return rows;
  }, [items, getChildren, isIndexed]);
  const branches = useMemo(
    () => (index && expansionMenu ? listBranches(index, hasChildItems) : null),
    [index, expansionMenu, hasChildItems],
  );
  const branchState = useCallback(
    (key: Key) => {
      const entry = index?.get(key);
      if (!entry || (!entry.children?.length && !hasChildItems?.(entry.item))) return null;
      return entry.children === undefined ? 'lazy' : 'loaded';
    },
    [index, hasChildItems],
  );
  const isBranch = useCallback((key: Key) => branchState(key) !== null, [branchState]);
  const loads = useTreeLoads(
    onLoadChildren &&
      ((key, context) => {
        const entry = index?.get(key);
        return entry && onLoadChildren(entry.item, context);
      }),
    isBranch,
  );
  return {
    loads: onLoadChildren ? loads : null,
    itemCount: index?.size,
    branchState,
    branches,
  };
}

/** Observe the reader's committed expansion, including controlled expansion, not a filter's. First loads stay with the sentinel. */
export function useRefreshOnExpand(
  expandedKeys: ReadonlySet<Key>,
  loads: TreeLoads | null,
  branchState: (key: Key) => 'loaded' | 'lazy' | null,
) {
  const previous = useRef<ReadonlySet<Key>>(new Set());
  useLayoutEffect(
    () => () => {
      previous.current = new Set();
    },
    [],
  );
  useLayoutEffect(() => {
    const before = previous.current;
    if (!loads) {
      if (before.size) previous.current = new Set();
      return;
    }
    const open = new Set<Key>();
    for (const key of before) {
      if (!expandedKeys.has(key)) loads.cancel(key);
    }
    for (const key of expandedKeys) {
      const branch = branchState(key);
      if (!branch) continue;
      open.add(key);
      if (before.has(key)) continue;
      if (branch === 'loaded' || loads.hasLoaded(key) || loads.errorOf(key))
        loads.load(key, 'expand');
    }
    previous.current = open;
  }, [expandedKeys, loads, branchState]);
}
