// The moves of a flat list as plain data: items placed beside another, and one step along the list.

import type { Key } from '../core/props.js';

/** Where a move lands: before or after the item `targetKey`. */
interface Landing<K extends Key> {
  targetKey: K;
  position: 'before' | 'after';
}

/** A move of one item beside another. */
export interface ItemMoveBeside<K extends Key> extends Landing<K> {
  key: K;
}

/**
 * A copy of `items` with the items `keys` together, in their current order, beside the target.
 * `items` itself when the target is missing or among the moved items, or no item moves.
 */
export function placeBeside<T>(
  items: readonly T[],
  { keys, targetKey, position }: Landing<Key> & { keys: Iterable<Key> },
  getKey: (item: T) => Key,
): readonly T[] {
  const moving = new Set(keys);
  const moved = items.filter((item) => moving.has(getKey(item)));
  const rest = items.filter((item) => !moving.has(getKey(item)));
  const target = rest.findIndex((item) => getKey(item) === targetKey);
  if (target === -1 || moved.length === 0) return items;
  return rest.toSpliced(position === 'before' ? target : target + 1, 0, ...moved);
}

/** Whether a move among `keys`, which hold both of its items, leaves the item where it is. */
export function isSamePlace<K extends Key>(
  keys: readonly K[],
  { key, targetKey, position }: ItemMoveBeside<K>,
): boolean {
  return keys.indexOf(targetKey) - keys.indexOf(key) === (position === 'before' ? 1 : -1);
}

/** The move of `key` one place toward the start (-1) or the end (1), or `null` at that end. */
export function stepBeside<K extends Key>(
  keys: readonly K[],
  key: K,
  step: -1 | 1,
): ItemMoveBeside<K> | null {
  const index = keys.indexOf(key);
  const targetKey = index < 0 ? undefined : keys[index + step];
  if (targetKey === undefined) return null;
  return { key, targetKey, position: step < 0 ? 'before' : 'after' };
}

/**
 * The move a drop of `key` on `targetKey` makes: the item takes the target's place, landing after it
 * when it comes from before it, and before it otherwise. `null` on itself or for a missing key.
 */
export function dropBeside<K extends Key>(
  keys: readonly K[],
  { key, targetKey }: Pick<ItemMoveBeside<K>, 'key' | 'targetKey'>,
): ItemMoveBeside<K> | null {
  const from = keys.indexOf(key);
  const to = keys.indexOf(targetKey);
  if (from < 0 || to < 0 || from === to) return null;
  return { key, targetKey, position: from < to ? 'after' : 'before' };
}
