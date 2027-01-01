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
import { readStateModel, stateAt, type StateModel, stateY } from './linked-states.js';
import { type ChartAxisScale, isAxisRange, isAxisValue } from './numeric-axis.js';
import type { StateSample } from './state-runs.js';

/** The x values a channel spans on one kind of axis, and whether it draws anything there. */
interface ChannelCapture {
  low: number;
  high: number;
  hasData: boolean;
}

export interface OrderedChannel {
  channel: LinkedChartChannel;
  /** A state channel's samples hold its state or bus value, at the level they draw at as `y`. */
  samples: StateSample[];
  /** A state channel's states, their style and levels. */
  states: StateModel | undefined;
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

/** A state channel's samples at their levels, with the state or bus value each holds. */
function toStateSamples(samples: readonly LinkedChartSample[], model: StateModel): StateSample[] {
  return samples.map(({ x, y, value }) => {
    if (model.bits !== undefined && value !== undefined) return { x, y: 0.5, value };
    const state = stateAt(model, y);
    return state === undefined ? { x, y: null } : { x, y: stateY(model, state), state };
  });
}

/** A channel's samples in x order and its home domain, read once per channel object. */
export function orderChannel(channel: LinkedChartChannel): OrderedChannel {
  const extents = readExtents(channel);
  const known = channels.get(channel);
  if (known?.extents.every((extent, list) => isShallowEqual(extent, extents[list]))) return known;
  const states = readStateModel(channel);
  const kind = states ? 'linear' : (channel.yScale ?? 'linear');
  const ordered = orderSamples(channel.samples);
  const samples = states ? toStateSamples(ordered, states) : ordered;
  const domain = (): ScaleInterval => {
    if (channel.yRange && isAxisRange(channel.yRange, kind)) return channel.yRange;
    return states ? states.home : findChannelExtent(channel);
  };
  const entry = {
    channel,
    samples,
    states,
    measured: samples.filter((p) => isAxisValue(p.y ?? Number.NaN, kind)),
    reference: states ? [] : orderSamples(channel.reference ?? []),
    band: states ? [] : orderSamples(channel.band?.map((p) => ({ ...p, y: null })) ?? []),
    domain: domain(),
    extents,
    captures: new Map<ChartAxisScale, ChannelCapture>(),
  };
  channels.set(channel, entry);
  return entry;
}

function scanCapture(ordered: OrderedChannel, kind: ChartAxisScale): ChannelCapture {
  const yScale = ordered.states ? 'linear' : (ordered.channel.yScale ?? 'linear');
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
