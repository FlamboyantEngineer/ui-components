// Whether a tree renders only the rows in view (specs/TREE.md, UIC-TREE-4.5).

import { readTreeChildren } from '../../utils/tree-reorder.js';
import type { TreeItemData, TreeProps } from './tree-props.js';

/** Above this many items, a tree that loses nothing visible by it virtualizes by itself. */
const automaticItemCount = 100;

/** Whether the tree holds more than `limit` items at any depth; it stops counting past the limit. */
function hasMoreItems<T>(
  items: readonly T[],
  getChildren: (item: T) => readonly T[] | undefined,
  limit: number,
): boolean {
  let count = 0;
  const pending = [items];
  for (let level = pending.pop(); level; level = pending.pop()) {
    count += level.length;
    if (count > limit) return true;
    for (const item of level) {
      const children = getChildren(item);
      if (children?.length) pending.push(children);
    }
  }
  return false;
}

/**
 * Whether the tree virtualizes: as `virtualized` says when it is set; otherwise when it holds more
 * than 100 items and virtualizing changes nothing a reader sees. A virtualized tree keeps a fixed
 * row height, so a tree whose labels wrap, or that renames in place with a draft and feedback in
 * the row, keeps drawing every row. `itemCount` is the count of an index the tree already holds,
 * which spares a second walk of the hierarchy.
 */
export function resolveTreeVirtualized<T extends TreeItemData>(
  props: Pick<TreeProps<T>, 'virtualized' | 'items' | 'getChildren' | 'wrap' | 'onRename'>,
  itemCount?: number,
): boolean {
  if (props.virtualized !== undefined) return props.virtualized;
  if (props.wrap === true || props.onRename !== undefined) return false;
  if (itemCount !== undefined) return itemCount > automaticItemCount;
  return hasMoreItems(props.items, props.getChildren ?? readTreeChildren, automaticItemCount);
}
