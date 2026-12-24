'use client';

// Counting a list's rows for automatic virtualization (specs/LIST-ROW.md, UIC-LIST-ROW-3.6).

import { useMemo } from 'react';
import {
  AUTOMATIC_VIRTUALIZATION_COUNT,
  shouldVirtualize,
} from '../../utils/automatic-virtualization.js';
import { HELD_ITEM_LIMIT, useHeldVirtualization } from '../../utils/use-held-virtualization.js';
import { useServerLimit } from '../../utils/use-server-limit.js';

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

/** How many entries `items` holds, read up to one past `limit`. */
function countUpTo(items: Iterable<unknown>, limit: number): number {
  if (Array.isArray(items)) return items.length;
  let count = 0;
  const iterator = items[Symbol.iterator]();
  while (count <= limit && iterator.next().done !== true) count += 1;
  return count;
}

/**
 * How many rows `items` draws, counting each section's rows through `getSectionItems`, read up to
 * one past `limit`; `undefined` when the rows cannot be read without using them up.
 */
function countListRows<T extends object>(
  items: Iterable<T> | undefined,
  getSectionItems: ((item: T) => Iterable<object> | undefined) | undefined,
  limit = AUTOMATIC_VIRTUALIZATION_COUNT,
): number | undefined {
  if (items === undefined || !isReusable(items)) return undefined;
  if (!getSectionItems) return countUpTo(items, limit);
  let count = 0;
  for (const item of items) {
    const section = getSectionItems(item);
    if (section !== undefined && !isReusable(section)) return undefined;
    count += section === undefined ? 1 : countUpTo(section, limit);
    if (count > limit) break;
  }
  return count;
}

/** The first items whose rows make up `limit`, each section kept whole. */
function takeListItems<T extends object>(
  items: Iterable<T>,
  getSectionItems: ((item: T) => Iterable<object> | undefined) | undefined,
  limit: number,
): T[] {
  const taken: T[] = [];
  let left = limit;
  for (const item of items) {
    if (left <= 0) break;
    const section = getSectionItems?.(item);
    left -= section && isReusable(section) ? countUpTo(section, left) : 1;
    taken.push(item);
  }
  return taken;
}

/**
 * Whether the list virtualizes, and the items it draws: all of them, or on the server and while
 * hydrating the first ones of a list that virtualizes. It virtualizes as `virtualized` says, else by
 * its rows, waiting while the reader is in a control of a row (UIC-LIST-ROW-3.6). The rows are
 * counted again when the items change.
 * Sticky headers stay in view only while every row is drawn, so a list with them counts none; rows
 * given as elements are not counted either.
 */
export function useListVirtualization<T extends object>({
  items,
  getSectionItems,
  stickyHeaders,
  virtualized,
}: {
  items: Iterable<T> | undefined;
  getSectionItems: ((item: T) => Iterable<object> | undefined) | undefined;
  stickyHeaders: boolean;
  virtualized: boolean | undefined;
}) {
  const count = useMemo(
    () => (stickyHeaders ? undefined : countListRows(items, getSectionItems)),
    [stickyHeaders, items, getSectionItems],
  );
  const { isVirtualized: virtualizes, onFocusCapture } = useHeldVirtualization({
    virtualizes: shouldVirtualize(count, virtualized),
    isAutomatic: virtualized === undefined && count !== undefined,
    canDrawAll: () =>
      (countListRows(items, getSectionItems, HELD_ITEM_LIMIT) ?? 0) <= HELD_ITEM_LIMIT,
  });
  const canCut = items !== undefined && isReusable(items);
  const limit = useServerLimit(virtualizes && canCut);
  const drawnItems = useMemo(
    () => (limit === undefined || !items ? items : takeListItems(items, getSectionItems, limit)),
    [items, getSectionItems, limit],
  );
  return { isVirtualized: virtualizes && limit === undefined, items: drawnItems, onFocusCapture };
}
