import type { Key } from '../core/props.js';
import { requireDefined } from './require-defined.js';
import { readTreeChildren, type TreeMoveRow } from './tree-reorder.js';

export interface VisibleTreeRowsOptions<T> {
  /** The keys of rows whose children are shown. */
  expandedKeys: Iterable<Key>;
  /** Children of an item. Defaults to its `children` property. */
  getChildren?: ((item: T) => readonly T[] | undefined) | undefined;
  /** Whether a row can move. Defaults to every row. */
  isMovable?: ((item: T) => boolean) | undefined;
  /** Whether a row is disabled, which takes no row inside it. Defaults to none. */
  isDisabled?: ((item: T) => boolean) | undefined;
}

/**
 * The rows a tree shows, in order: top-level items and the children of expanded items. It walks
 * without recursion, so a deep tree cannot overflow the call stack.
 */
export function getVisibleTreeRows<T extends { id: Key }>(
  items: readonly T[],
  {
    expandedKeys,
    getChildren = readTreeChildren,
    isMovable = () => true,
    isDisabled = () => false,
  }: VisibleTreeRowsOptions<T>,
): TreeMoveRow<T>[] {
  const expanded = new Set(expandedKeys);
  const rows: TreeMoveRow<T>[] = [];
  const levels = [{ items: items[Symbol.iterator](), parentKey: null as Key | null }];
  while (levels.length > 0) {
    const level = requireDefined(levels.at(-1));
    const next = level.items.next();
    if (next.done) {
      levels.pop();
      continue;
    }
    const item = next.value;
    const children = getChildren(item);
    const isExpanded = expanded.has(item.id) && Boolean(children?.length);
    rows.push({
      key: item.id,
      parentKey: level.parentKey,
      item,
      isMovable: isMovable(item),
      isDisabled: isDisabled(item),
      isExpanded,
    });
    if (isExpanded && children)
      levels.push({ items: children[Symbol.iterator](), parentKey: item.id });
  }
  return rows;
}
