import { isPlainRecord } from '../../utils/is-plain-record.js';
import type { MiniAppState } from './mini-app-document.js';

// The mini-app's script shares the frame with the bridge and can post on the port directly, and a
// port carries structured clones, so a posted state may hold a `Map`, a `Date`, a cycle or
// the same array many times over.

/** How deep a saved state may nest; a deeper value is refused. */
const maxStateDepth = 64;

/** Whether every index of `value` holds an item. The keys of a huge empty array are none. */
const isDense = (value: readonly unknown[]) => Object.keys(value).length === value.length;

/**
 * Whether `value` is a tree of JSON values. JSON holds no object twice, so one met again is refused:
 * it is a cycle, or shared so often that following every path to it would never end.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- the boundary reader's own walk over an unchecked value.
function isJsonTree(value: unknown, seen: Set<object>, depth: number): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || depth >= maxStateDepth || seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    return isDense(value) && value.every((item) => isJsonTree(item, seen, depth + 1));
  }
  return (
    isPlainRecord(value) && Object.values(value).every((item) => isJsonTree(item, seen, depth + 1))
  );
}

/** Whether a posted value is a JSON value, nested no deeper than `maxStateDepth`. */
export function isMiniAppState(value: unknown): value is MiniAppState {
  return isJsonTree(value, new Set(), 0);
}
