/** The first and last of some values, both included. */
export interface ValueSpan {
  first: number;
  last: number;
}

/**
 * The first and last of `values`, unless they lie more than `limit` apart: then of the stretch of
 * `limit` that holds the most of them, the latest one on a tie. A drawing that takes its range from
 * its data uses it, so one placeholder value (a year 1 or a year 9999) cannot stretch it over
 * thousands of years. `null` without values.
 */
export function findDensestSpan(values: Iterable<number>, limit: number): ValueSpan | null {
  const all = [...values];
  let low = Infinity;
  let high = -Infinity;
  for (const value of all) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  if (low > high) return null;
  if (high - low <= limit) return { first: low, last: high };
  const sorted = all.sort((a, b) => a - b);
  let best = { from: 0, count: 0 };
  let from = 0;
  for (const [index, value] of sorted.entries()) {
    while (value - (sorted[from] ?? value) > limit) from += 1;
    const count = index - from + 1;
    if (count >= best.count) best = { from, count };
  }
  const first = sorted[best.from] ?? low;
  return { first, last: sorted[best.from + best.count - 1] ?? first };
}
