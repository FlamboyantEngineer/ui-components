/**
 * `index` within a list of `count` items, continuing from the other end past either end; a fraction
 * is cut off, and an empty list or an index that is no finite number gives 0.
 */
export function wrapIndex(index: number, count: number): number {
  if (count === 0 || !Number.isFinite(index)) return 0;
  return ((Math.trunc(index) % count) + count) % count;
}
