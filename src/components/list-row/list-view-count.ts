// Counting a list's rows for automatic virtualization (specs/LIST-ROW.md, UIC-LIST-ROW-3.6).

import { useMemo } from 'react';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from '../../utils/automatic-virtualization.js';

/**
 * Whether `items` can be read more than once: an array, a Set or another collection, not a
 * one-shot iterator, which reading to count would use up.
 */
function isReusable(items: Iterable<unknown>): boolean {
  if (Array.isArray(items)) return true;
  // An iterator hands out itself, where a collection makes a fresh one each time.
  const iterator: unknown = items[Symbol.iterator]();
  return iterator !== items;
}

/** How many entries `items` holds, read up to one past the threshold. */
function countUpToThreshold(items: Iterable<unknown>): number {
  if (Array.isArray(items)) return items.length;
  let count = 0;
  const iterator = items[Symbol.iterator]();
  while (count <= AUTOMATIC_VIRTUALIZATION_COUNT && iterator.next().done !== true) count += 1;
  return count;
}

/**
 * How many rows `items` draws, counting each section's rows through `getSectionItems`, read up to
 * one past the threshold; `undefined` when the rows cannot be read without using them up.
 */
function countListRows<T extends object>(
  items: Iterable<T> | undefined,
  getSectionItems: ((item: T) => Iterable<object> | undefined) | undefined,
): number | undefined {
  if (items === undefined || !isReusable(items)) return undefined;
  if (!getSectionItems) return countUpToThreshold(items);
  let count = 0;
  for (const item of items) {
    const section = getSectionItems(item);
    if (section !== undefined && !isReusable(section)) return undefined;
    count += section === undefined ? 1 : countUpToThreshold(section);
    if (count > AUTOMATIC_VIRTUALIZATION_COUNT) break;
  }
  return count;
}

/**
 * The rows a list counts for automatic virtualization, read again when its items change. Sticky
 * headers stay in view only while every row is drawn, so a list with them counts none; rows given
 * as elements are not counted either.
 */
export function useListRowCount<T extends object>(
  items: Iterable<T> | undefined,
  getSectionItems: ((item: T) => Iterable<object> | undefined) | undefined,
  stickyHeaders: boolean,
): number | undefined {
  return useMemo(
    () => (stickyHeaders ? undefined : countListRows(items, getSectionItems)),
    [stickyHeaders, items, getSectionItems],
  );
}
