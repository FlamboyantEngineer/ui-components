// Appends to a streamed channel's samples and drops the oldest (specs/CHART.md, UIC-CHART-19.1).

import type { LinkedChartSample } from './linked-channel.js';

/** How much of a stream to keep: the last samples, the last span of x, or both. */
export interface LinkedStreamLimit {
  /** Keeps at most this many samples. */
  keepLast?: number | undefined;
  /** Keeps the samples within this distance in x of the newest. */
  keepSpan?: number | undefined;
}

/**
 * A channel's samples with `added` appended in x order, keeping what `limit` allows. Samples
 * older than the last kept one are dropped, so a stream only grows forward.
 */
export function appendLinkedSamples(
  samples: readonly LinkedChartSample[],
  added: readonly LinkedChartSample[],
  limit: LinkedStreamLimit = {},
): LinkedChartSample[] {
  const last = samples.at(-1)?.x ?? -Infinity;
  const all = [...samples, ...added.filter((sample) => sample.x >= last)];
  const newest = all.at(-1)?.x ?? 0;
  const { keepLast = Infinity, keepSpan = Infinity } = limit;
  let start = Math.max(0, all.length - keepLast);
  while (start < all.length && (all[start]?.x ?? newest) < newest - keepSpan) start++;
  return start > 0 ? all.slice(start) : all;
}
