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
 * A channel's samples with `added` appended in x order, keeping what `limit` allows. `added` is
 * read in order, and a sample older than the newest before it, held or added, is left out, so a
 * stream only grows forward.
 */
export function appendLinkedSamples(
  samples: readonly LinkedChartSample[],
  added: readonly LinkedChartSample[],
  limit: LinkedStreamLimit = {},
): LinkedChartSample[] {
  const all = [...samples];
  let newest = samples.at(-1)?.x ?? -Infinity;
  for (const sample of added) {
    if (sample.x < newest) continue;
    all.push(sample);
    newest = sample.x;
  }
  const { keepLast = Infinity, keepSpan = Infinity } = limit;
  let start = Math.max(0, all.length - keepLast);
  while (start < all.length && (all[start]?.x ?? newest) < newest - keepSpan) start++;
  return start > 0 ? all.slice(start) : all;
}
