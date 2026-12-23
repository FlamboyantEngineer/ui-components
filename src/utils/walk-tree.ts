import { requireDefined } from './require-defined.js';

/** Reads an item's children; without one every item is a leaf. */
type ChildrenReader<T> = ((item: T) => readonly T[] | null | undefined) | undefined;

/** Every item of a tree in reading order, each before its children. */
export function* walkTree<T>(items: readonly T[], getChildren: ChildrenReader<T>): Generator<T> {
  const levels = [items[Symbol.iterator]()];
  while (levels.length > 0) {
    const next = requireDefined(levels.at(-1)).next();
    if (next.done) {
      levels.pop();
      continue;
    }
    yield next.value;
    const children = getChildren?.(next.value);
    if (children?.length) levels.push(children[Symbol.iterator]());
  }
}

/**
 * Whether `items` hold more than `limit` items at any depth, open or not; it stops reading once a
 * level takes the count past the limit. Collections compare it with their automatic virtualization threshold.
 */
export function hasMoreItems<T>(
  items: readonly T[],
  getChildren: ChildrenReader<T>,
  limit: number,
): boolean {
  let count = 0;
  const pending = [items];
  // Level by level, so a long list of leaves counts at once without asking each for children.
  for (let level = pending.pop(); level; level = pending.pop()) {
    count += level.length;
    if (count > limit) return true;
    for (const item of level) {
      const children = getChildren?.(item);
      if (children?.length) pending.push(children);
    }
  }
  return false;
}
