'use client';

// Whether a tree renders only the rows in view (specs/TREE.md, UIC-TREE-4.5).

import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';
import { readSizeProp } from '../../utils/number-props.js';
import { readTreeChildren } from '../../utils/tree-reorder.js';
import { HELD_ITEM_LIMIT, useHeldVirtualization } from '../../utils/use-held-virtualization.js';
import { hasMoreItems } from '../../utils/walk-tree.js';
import type { TreeItemData, TreeProps, TreeSize } from './tree-props.js';

type VirtualizationProps<T extends TreeItemData> = Pick<
  TreeProps<T>,
  'virtualized' | 'items' | 'getChildren' | 'wrap' | 'rowHeight' | 'onRename'
>;

const virtualRowHeights: Readonly<Record<TreeSize, number>> = { sm: 28, md: 32, lg: 40 };

/** A virtualized tree's row height (the size's own unless given), and none for one drawn in flow. */
export function toRowHeight(virtualized: boolean, rowHeight: number | undefined, size: TreeSize) {
  return virtualized ? readSizeProp(rowHeight, virtualRowHeights[size], 'Tree rowHeight') : null;
}

/** Whether a tree that virtualizes measures its rows: by itself, with no row height set. */
export function measuresTreeRows<T extends TreeItemData>({
  virtualized,
  rowHeight,
}: Pick<TreeProps<T>, 'virtualized' | 'rowHeight'>): boolean {
  return virtualized === undefined && !rowHeight;
}

/** Whether virtualizing changes nothing a reader sees: a fixed row height clips wrapped labels. */
function canVirtualize<T extends TreeItemData>(props: VirtualizationProps<T>): boolean {
  return (props.wrap !== true || measuresTreeRows(props)) && props.onRename === undefined;
}

/** Whether the tree holds more than `limit` items, by the count it has or by reading them. */
function hasMoreRows<T extends TreeItemData>(
  { items, getChildren = readTreeChildren }: VirtualizationProps<T>,
  itemCount: number | undefined,
  limit: number,
): boolean {
  return itemCount === undefined ? hasMoreItems(items, getChildren, limit) : itemCount > limit;
}

/**
 * Whether the tree virtualizes: as `virtualized` says when it is set; otherwise when it holds more
 * than 100 items and virtualizing changes nothing a reader sees. A tree that renames in place, with
 * a draft and feedback in the row, or whose labels wrap at a fixed row height, keeps drawing every
 * row. `itemCount` is the count of an index the tree already holds,
 * which spares a second walk of the hierarchy.
 */
export function resolveTreeVirtualized<T extends TreeItemData>(
  props: VirtualizationProps<T>,
  itemCount?: number,
): boolean {
  if (props.virtualized !== undefined) return props.virtualized;
  return canVirtualize(props) && hasMoreRows(props, itemCount, AUTOMATIC_VIRTUALIZATION_COUNT);
}

/**
 * Whether the tree virtualizes now: a tree that does so by itself waits while the reader is in a
 * control of a row (UIC-TREE-4.5).
 */
export function useTreeVirtualized<T extends TreeItemData>(
  props: VirtualizationProps<T>,
  itemCount?: number,
) {
  return useHeldVirtualization({
    virtualizes: resolveTreeVirtualized(props, itemCount),
    isAutomatic: props.virtualized === undefined && canVirtualize(props),
    canDrawAll: () => !hasMoreRows(props, itemCount, HELD_ITEM_LIMIT),
  });
}
