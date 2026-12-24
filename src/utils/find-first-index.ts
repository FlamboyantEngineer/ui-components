/**
 * The first index below `count` for which `holds` is true, or `count`, for a test that holds from some
 * index on. It halves the range at each step, so a long list is asked about few of its items.
 */
export function findFirstIndex(count: number, holds: (index: number) => boolean): number {
  let low = 0;
  let high = count;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (holds(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}
