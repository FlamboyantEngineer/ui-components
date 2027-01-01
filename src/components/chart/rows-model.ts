// The rows layout's model: an amplitude row's range fitted to its view and its miniature axis
// (specs/CHART.md, UIC-CHART-15.10).

import type { LinearScale, ScaleInterval, ScaleTick } from '../../utils/linear-scale.js';
import { sliceSamples } from './linked-channel.js';
import { getYAxisKey } from './linked-model.js';
import { isAxisRange } from './numeric-axis.js';
import type { OrderedChannel } from './ordered-channel.js';

/** The default and the least height of a row, in pixels. */
const rowHeights = { initial: 32, least: 16 } as const;

/** A row's height from the host's request: whole pixels, at least `rowHeights.least`. */
export function readRowHeight(requested: number | undefined): number {
  if (requested === undefined || !Number.isFinite(requested)) return rowHeights.initial;
  return Math.max(rowHeights.least, Math.round(requested));
}

const identity = (value: number) => value;

/**
 * The range an amplitude row shows when its channel fixes none: its samples in `visible`, a tenth
 * of the span they take wider each way (of their decades on a logarithmic axis, which counts its
 * positive values only), so the trace keeps off the row's edges.
 */
function fitRow(entry: OrderedChannel, visible: ScaleInterval): ScaleInterval | undefined {
  const kind = entry.channel.yScale ?? 'linear';
  const toAxis = kind === 'log' ? Math.log10 : identity;
  const fromAxis = kind === 'log' ? (value: number) => 10 ** value : identity;
  let low = Infinity;
  let high = -Infinity;
  for (const { y } of sliceSamples(entry.measured, visible)) {
    const value = y === null ? Number.NaN : toAxis(y);
    if (!Number.isFinite(value)) continue;
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  if (low > high) return undefined;
  const pad = low === high ? Math.max(1, Math.abs(low)) / 10 : (high - low) / 10;
  const range: ScaleInterval = [fromAxis(low - pad), fromAxis(high + pad)];
  return isAxisRange(range, kind) ? range : undefined;
}

/** Every amplitude row's fitted home by axis key; rows whose channel fixes a range keep it. */
export function fitRows(
  ordered: readonly OrderedChannel[],
  visible: ScaleInterval,
): Map<string, ScaleInterval> {
  const homes = new Map<string, ScaleInterval>();
  for (const entry of ordered) {
    if (entry.states || entry.channel.yRange) continue;
    const range = fitRow(entry, visible);
    if (range) homes.set(getYAxisKey(entry.channel, 'rows'), range);
  }
  return homes;
}

/** A row's unrounded ends, to three significant digits or as many more as tell them apart. */
function writeEnds([low, high]: ScaleInterval, locale: string | undefined): [string, string] {
  let labels: [string, string] = ['', ''];
  for (let digits = 3; digits <= 21; digits++) {
    const write = new Intl.NumberFormat(locale, { maximumSignificantDigits: digits });
    labels = [write.format(low), write.format(high)];
    if (labels[0] !== labels[1]) break;
  }
  return labels;
}

/**
 * A row's miniature axis: its lowest and highest nice tick in view, or the ends of its range when
 * fewer than two fit, written with the digits that tell them apart.
 */
export function rowTicks(
  y: LinearScale,
  options: { format?: ((value: number) => string) | undefined; locale?: string | undefined },
): Array<ScaleTick<number>> {
  const ticks = y.ticks();
  const first = ticks[0];
  const last = ticks.at(-1);
  if (first && last && ticks.length > 1) return [first, last];
  const { format } = options;
  const labels = format ? y.domain.map(format) : writeEnds(y.domain, options.locale);
  return y.domain.map((value, index) => ({
    value,
    label: labels[index] ?? '',
    position: y.map(value),
  }));
}
