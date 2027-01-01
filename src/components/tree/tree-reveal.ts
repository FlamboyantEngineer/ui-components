'use client';

import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef } from 'react';
import type { CollectionHandle, CollectionRevealMiss } from '../../core/events.js';
import type { Key } from '../../core/props.js';
import { isFocusLost } from '../../utils/focus-target.js';
import { requireDefined } from '../../utils/require-defined.js';
import { type RevealLayout, useCollectionHandle } from '../../utils/use-collection-handle.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { walkTree } from '../../utils/walk-tree.js';
import type { TreeHandle, TreeItemData } from './tree-props.js';
import type { TreeLoads } from './use-tree-loads.js';

type ReadChildren<T> = (item: T) => readonly T[] | undefined;

interface TreeHandleOptions<T extends TreeItemData> {
  /** Every item, as the caller gives them, and how to reach their children. */
  all: { items: readonly T[]; getChildren: ReadChildren<T> };
  /** The items the filter keeps, and how to reach their kept children. */
  shown: { items: readonly T[]; getChildren: ReadChildren<T> };
  /** The rows whose children show, ancestors revealed by a filter included. */
  expandedKeys: ReadonlySet<Key>;
  isVirtualized: boolean;
  loads?: TreeLoads | null | undefined;
  /** The row whose menu last collapsed the whole tree, until focus followed it to its branch. */
  collapsedFromRef: RefObject<Key | null>;
  /** The caller's ref to the tree's root. */
  ref?: Ref<HTMLDivElement> | undefined;
}

/**
 * Why the tree does not show an item now: no loaded item has the id, the filter hides it, or an
 * ancestor holding it is collapsed.
 */
function locateTreeItem<T extends TreeItemData>(
  key: Key,
  { all, shown, expandedKeys }: Pick<TreeHandleOptions<T>, 'all' | 'shown' | 'expandedKeys'>,
): CollectionRevealMiss | null {
  const levels = [{ items: shown.items, index: 0, isVisible: true }];
  while (levels.length > 0) {
    const level = requireDefined(levels.at(-1));
    const item = level.items[level.index++];
    if (!item) {
      levels.pop();
      continue;
    }
    if (item.id === key) return level.isVisible ? null : 'collapsed';
    const children = shown.getChildren(item);
    if (children?.length) {
      levels.push({
        items: children,
        index: 0,
        isVisible: level.isVisible && expandedKeys.has(item.id),
      });
    }
  }
  if (all.items !== shown.items || all.getChildren !== shown.getChildren) {
    for (const item of walkTree(all.items, all.getChildren)) if (item.id === key) return 'filtered';
  }
  return 'missing';
}

/** The top-level row of the branch that holds an item, or the item itself at the top. */
function findTopKey<T extends TreeItemData>(
  key: Key,
  { items, getChildren }: TreeHandleOptions<T>['shown'],
): Key | undefined {
  for (const top of items)
    for (const item of walkTree([top], getChildren)) if (item.id === key) return top.id;
  return undefined;
}

/**
 * Collapse all removes the nested row whose menu ran it, which leaves the closing menu no row to give
 * focus back to: the branch's top-level row takes it (UIC-TREE-3.10).
 */
function useCollapseFocus<T extends TreeItemData>(
  { shown, expandedKeys, collapsedFromRef }: Omit<TreeHandleOptions<T>, 'isVirtualized' | 'ref'>,
  rootRef: RefObject<HTMLElement | null>,
  revealRef: RefObject<CollectionHandle | null>,
) {
  const latestShown = useLatest(shown);
  useEffect(() => {
    const from = collapsedFromRef.current;
    collapsedFromRef.current = null;
    if (from === null || !rootRef.current || !isFocusLost(rootRef.current)) return;
    const top = findTopKey(from, latestShown.current);
    if (top !== undefined && top !== from) void revealRef.current?.focusKey(top);
  }, [expandedKeys, collapsedFromRef, latestShown, rootRef, revealRef]);
}

/**
 * The tree's handle on `handleRef`, revealing rows by id whether or not they are drawn. It returns
 * the ref for the tree's element, merged with the caller's, and the ref that receives the layout a
 * virtualized tree draws with, which places the rows it has not drawn; the tree's element is what
 * scrolls then.
 */
export function useTreeHandle<T extends TreeItemData>(
  handleRef: Ref<TreeHandle> | undefined,
  { isVirtualized, ref, ...parts }: TreeHandleOptions<T>,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<RevealLayout>(null);
  const revealRef = useRef<CollectionHandle>(null);
  useCollectionHandle(revealRef, {
    locate: (key) => locateTreeItem(key, parts),
    getRoot: () => rootRef.current,
    virtual: isVirtualized
      ? { getLayout: () => layoutRef.current, getScroller: () => rootRef.current }
      : null,
  });
  useCollapseFocus(parts, rootRef, revealRef);
  const latest = useLatest(parts);
  useImperativeHandle(
    handleRef,
    () => ({
      ...requireDefined(revealRef.current),
      reloadChildren(key) {
        latest.current.loads?.load(key, 'reload');
      },
      reloadExpanded() {
        const { loads, expandedKeys } = latest.current;
        if (loads) for (const key of expandedKeys) loads.load(key, 'reload');
      },
    }),
    [latest],
  );
  return { ref: useMergedRefs(ref, rootRef), layoutRef, rootRef, revealRef };
}
