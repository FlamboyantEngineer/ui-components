// Whether a tree renders only the rows in view (specs/TREE.md, UIC-TREE-4.5).

import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';
import { readTreeChildren } from '../../utils/tree-reorder.js';
import { hasMoreItems } from '../../utils/walk-tree.js';
import type { TreeItemData, TreeProps } from './tree-props.js';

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
  if (itemCount !== undefined) return itemCount > AUTOMATIC_VIRTUALIZATION_COUNT;
  return hasMoreItems(
    props.items,
    props.getChildren ?? readTreeChildren,
    AUTOMATIC_VIRTUALIZATION_COUNT,
  );
}
