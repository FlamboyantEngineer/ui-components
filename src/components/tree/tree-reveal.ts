'use client';

import { type Ref, useRef } from 'react';
import type { CollectionRevealMiss } from '../../core/events.js';
import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { type RevealLayout, useCollectionHandle } from '../../utils/use-collection-handle.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { walkTree } from '../../utils/walk-tree.js';
import type { TreeHandle, TreeItemData } from './tree-props.js';

type ReadChildren<T> = (item: T) => readonly T[] | undefined;

interface TreeHandleOptions<T extends TreeItemData> {
  /** Every item, as the caller gives them, and how to reach their children. */
  all: { items: readonly T[]; getChildren: ReadChildren<T> };
  /** The items the filter keeps, and how to reach their kept children. */
  shown: { items: readonly T[]; getChildren: ReadChildren<T> };
  /** The rows whose children show, ancestors revealed by a filter included. */
  expandedKeys: ReadonlySet<Key>;
  isVirtualized: boolean;
  /** The caller's ref to the tree's root. */
  ref?: Ref<HTMLDivElement> | undefined;
}

/**
 * Why the tree does not show an item now: no loaded item has the id, the filter hides it, or an
 * ancestor holding it is collapsed.
 */
function locateTreeItem<T extends TreeItemData>(
  key: Key,
  { all, shown, expandedKeys }: Omit<TreeHandleOptions<T>, 'isVirtualized' | 'ref'>,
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
  useCollectionHandle(handleRef, {
    locate: (key) => locateTreeItem(key, parts),
    getRoot: () => rootRef.current,
    virtual: isVirtualized
      ? { getLayout: () => layoutRef.current, getScroller: () => rootRef.current }
      : null,
  });
  return { ref: useMergedRefs(ref, rootRef), layoutRef };
}
