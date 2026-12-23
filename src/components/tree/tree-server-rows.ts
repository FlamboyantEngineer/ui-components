// The rows a tree that virtualizes draws on the server and while hydrating (specs/TREE.md, UIC-TREE-4.5).
import { useMemo } from 'react';
import type { Key } from '../../core/props.js';
import type { TreeItemData } from './tree-props.js';

/**
 * The first `count` rows in reading order: top-level items and the children of expanded ones, each
 * expanded item's children cut where the count runs out. Collapsed items keep their children,
 * which draw no row.
 */
function takeTreeRows<T extends TreeItemData>(
  shown: { items: readonly T[]; getChildren: (item: T) => readonly T[] | undefined },
  expandedKeys: ReadonlySet<Key>,
  count: number,
) {
  const cut = new Map<T, readonly T[]>();
  let left = count;
  const take = (items: readonly T[]): T[] => {
    const taken: T[] = [];
    for (const item of items) {
      if (left <= 0) break;
      left -= 1;
      taken.push(item);
      const children = shown.getChildren(item);
      if (children && expandedKeys.has(item.id)) cut.set(item, take(children));
    }
    return taken;
  };
  const items = take(shown.items);
  const getChildren = (item: T) => cut.get(item) ?? shown.getChildren(item);
  return { items, getChildren };
}

/** Rows and how to reach their children. */
export interface TreeShownRows<T> {
  items: readonly T[];
  getChildren: (item: T) => readonly T[] | undefined;
}

/** The filtered rows, or the first `serverRowCount` of them where the tree draws no more. */
export function useServerRows<T extends TreeItemData>(
  filtered: TreeShownRows<T>,
  expandedKeys: ReadonlySet<Key>,
  serverRowCount: number | undefined,
): TreeShownRows<T> {
  return useMemo(
    () =>
      serverRowCount === undefined
        ? filtered
        : takeTreeRows(filtered, expandedKeys, serverRowCount),
    [filtered, expandedKeys, serverRowCount],
  );
}
