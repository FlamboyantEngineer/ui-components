// What a linked chart reads from a channel once, however often its other channels, its view or its
// axes change (specs/CHART.md).

import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import {
  findChannelExtent,
  type LinkedChartChannel,
  type LinkedChartSample,
  orderSamples,
} from './linked-channel.js';
import { type ChartAxisScale, isAxisRange, isAxisValue } from './numeric-axis.js';

/** The x values a channel spans on one kind of axis, and whether it draws anything there. */
interface ChannelCapture {
  low: number;
  high: number;
  hasData: boolean;
}

export interface OrderedChannel {
  channel: LinkedChartChannel;
  samples: LinkedChartSample[];
  measured: LinkedChartSample[];
  reference: LinkedChartSample[];
  band: LinkedChartSample[];
  /** The channel's home y domain: its readable `yRange`, else its data extent. */
  domain: ScaleInterval;
  /** Each list's length and end samples when it was read: one that grew or rolled is read again. */
  extents: ListExtent[];
  captures: Map<ChartAxisScale, ChannelCapture>;
}

const channels = new WeakMap<LinkedChartChannel, OrderedChannel>();

/** A list's length, then its first and last sample. */
type ListExtent = readonly [length: number | undefined, first?: object, last?: object];

function readExtents({ samples, reference, band }: LinkedChartChannel): ListExtent[] {
  return [samples, reference, band].map((list) => [list?.length, list?.[0], list?.at(-1)]);
}

/** A channel's samples in x order and its home domain, read once per channel object. */
export function orderChannel(channel: LinkedChartChannel): OrderedChannel {
  const extents = readExtents(channel);
  const known = channels.get(channel);
  if (known?.extents.every((extent, list) => isShallowEqual(extent, extents[list]))) return known;
  const kind = channel.yScale ?? 'linear';
  const samples = orderSamples(channel.samples);
  const ordered = {
    channel,
    samples,
    measured: samples.filter((p) => isAxisValue(p.y ?? Number.NaN, kind)),
    reference: orderSamples(channel.reference ?? []),
    band: orderSamples(channel.band?.map((p) => ({ ...p, y: null })) ?? []),
    domain:
      channel.yRange && isAxisRange(channel.yRange, kind)
        ? channel.yRange
        : findChannelExtent(channel),
    extents,
    captures: new Map<ChartAxisScale, ChannelCapture>(),
  };
  channels.set(channel, ordered);
  return ordered;
}

function scanCapture(ordered: OrderedChannel, kind: ChartAxisScale): ChannelCapture {
  const yScale = ordered.channel.yScale ?? 'linear';
  const isValue = (value: number | null | undefined): value is number =>
    isAxisValue(value ?? Number.NaN, yScale);
  const isDrawn = ({ y, lower, upper }: LinkedChartSample) =>
    isValue(y) || (isValue(lower) && isValue(upper) && lower <= upper);
  const capture = { low: Infinity, high: -Infinity, hasData: false };
  // A comparison trace draws no band, whatever bounds its samples carry.
  const reference = ordered.reference.map(({ x, y }) => ({ x, y }));
  for (const list of [ordered.samples, reference, ordered.band]) {
    for (const sample of list) {
      if (!isAxisValue(sample.x, kind)) continue;
      capture.low = Math.min(capture.low, sample.x);
      capture.high = Math.max(capture.high, sample.x);
      capture.hasData ||= isDrawn(sample);
    }
  }
  return capture;
}

/** Scans the original grid once per channel, including comparison-only and band-only channels. */
export function readCapture(ordered: OrderedChannel, kind: ChartAxisScale): ChannelCapture {
  const known = ordered.captures.get(kind);
  if (known) return known;
  const capture = scanCapture(ordered, kind);
  ordered.captures.set(kind, capture);
  return capture;
}
