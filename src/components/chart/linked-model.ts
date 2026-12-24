import type { LinearScale, ScaleInterval } from '../../utils/linear-scale.js';
import { requireDefined } from '../../utils/require-defined.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { type LinkedChartCursorSample, readCursorSample } from './cursor-sampling.js';
import {
  drawBand,
  drawTrace,
  findNearestSample,
  type LinkedChartChannel,
  type LinkedChartSample,
  measureChannel,
  sliceSamples,
} from './linked-channel.js';
import {
  type ChartAxisScale,
  createNumericAxis,
  findAxisExtent,
  isAxisRange,
} from './numeric-axis.js';
import { orderChannel, type OrderedChannel, readCapture } from './ordered-channel.js';
import { getReadingFormat } from './value-format.js';

/** The plot's top edge in each layout. An overlay leaves room for its axis titles. */
const plotTop = { stacked: 12, overlay: 24 } as const;

export type LinkedChartLayout = keyof typeof plotTop;

/** A channel's label and unit, as column heads, legends and menus name it. */
export function channelTitle({ label, unit }: Pick<LinkedChartChannel, 'label' | 'unit'>): string {
  return unit ? `${label} (${unit})` : label;
}

/** Overlay channels share an axis only when they name it and agree on unit and scale. */
export function getYAxisKey(channel: LinkedChartChannel, layout: LinkedChartLayout): string {
  if (layout === 'stacked' || channel.yAxis === undefined)
    return JSON.stringify(['channel', toKeyIdentity(channel.id)]);
  return JSON.stringify([
    'axis',
    toKeyIdentity(channel.yAxis),
    channel.unit ?? '',
    channel.yScale ?? 'linear',
  ]);
}

interface AxisOptions {
  height: number;
  layout: LinkedChartLayout;
  /** The locale numbers are written in where a channel has no `formatY`. */
  locale?: string | undefined;
  /** Visible y ranges by `getYAxisKey`, which replace the axes' home domains. */
  ranges?: ReadonlyMap<string, ScaleInterval> | undefined;
}

interface AxisGroup {
  members: LinkedChartChannel[];
  low: number;
  high: number;
}

/** Every channel's ordered samples and home domain, in caller order. */
export function orderChannels(channels: readonly LinkedChartChannel[]): OrderedChannel[] {
  return channels.map(orderChannel);
}

/**
 * One numeric axis per group of channels. A shared axis spans every member's domain, its home,
 * unless the host's ranges name another.
 */
function prepareAxes(ordered: readonly OrderedChannel[], options: AxisOptions) {
  const { height, layout, locale, ranges } = options;
  const groups = new Map<string, AxisGroup>();
  for (const {
    channel,
    domain: [low, high],
  } of ordered) {
    const key = getYAxisKey(channel, layout);
    const group = groups.get(key);
    if (!group) {
      groups.set(key, { members: [channel], low, high });
      continue;
    }
    group.members.push(channel);
    group.low = Math.min(group.low, low);
    group.high = Math.max(group.high, high);
  }
  return [...groups].map(([key, { members, low, high }]) => {
    const first = requireDefined(members[0]);
    const kind = first.yScale ?? 'linear';
    const home: ScaleInterval = [low, high];
    const range = ranges?.get(key);
    const y = createNumericAxis({
      domain: range && isAxisRange(range, kind) ? range : home,
      range: [height - 28, plotTop[layout]],
      kind,
      format: first.formatY,
      locale,
      tickCount: 4,
    });
    return { key, home, kind, y, members };
  });
}

export type LinkedChartAxis = ReturnType<typeof prepareAxes>[number];

interface PreparedChannel extends OrderedChannel {
  y: LinkedChartAxis['y'];
  /** The key of the channel's axis. */
  axis: string;
  writeY: (value: number) => string;
}

interface PreparedChannels {
  axes: LinkedChartAxis[];
  channels: PreparedChannel[];
}

/**
 * Channels in caller order, each with the axis of its group. Cheap: the ordering and extents come
 * from `orderChannels`, so only the axes are built again when the y ranges or height change.
 */
export function prepareChannels(
  ordered: readonly OrderedChannel[],
  options: AxisOptions,
): PreparedChannels {
  const axes = prepareAxes(ordered, options);
  const write = getReadingFormat(options.locale);
  const byChannel = new Map(axes.flatMap((axis) => axis.members.map((c) => [c, axis] as const)));
  return {
    axes,
    channels: ordered.flatMap((entry) => {
      const axis = byChannel.get(entry.channel);
      if (!axis) return [];
      return [{ ...entry, y: axis.y, axis: axis.key, writeY: entry.channel.formatY ?? write }];
    }),
  };
}

/** The x extent of every channel, and whether any of them draws something. */
export function getCaptureDomain(channels: readonly LinkedChartChannel[], kind: ChartAxisScale) {
  const captures = orderChannels(channels).map((entry) => readCapture(entry, kind));
  const extent = findAxisExtent(
    captures.flatMap(({ low, high }) => [low, high]),
    kind,
  );
  return { hasData: captures.some((capture) => capture.hasData), extent };
}

/** Everything of a lane that is computed from its samples. */
function readLane(prepared: PreparedChannel, x: LinearScale) {
  const { channel, y } = prepared;
  const samples = sliceSamples(prepared.samples, x.domain);
  const visible = samples.filter((p) => Number.isFinite(x.map(p.x)));
  return {
    line: drawTrace(samples, x, y),
    reference: drawTrace(sliceSamples(prepared.reference, x.domain), x, y).path,
    band: [drawBand(samples, x, y), drawBand(sliceSamples(prepared.band, x.domain), x, y)]
      .filter(Boolean)
      .join(' '),
    measurements: measureChannel(visible, { channel, band: prepared.band, range: x.domain }),
  };
}

/** Where an axis puts values. The middle of its domain tells a log axis from a linear one. */
function placementKey({ domain, range, map }: LinearScale): string {
  return [...domain, ...range, map((domain[0] + domain[1]) / 2)].join();
}

const drawnLanes = new WeakMap<
  readonly LinkedChartSample[],
  { key: string; lane: ReturnType<typeof readLane> }
>();

/**
 * A channel drawn on its axes. A channel whose samples and axes put every value where they did
 * keeps its last drawing, so new samples of one channel cost the others nothing.
 */
export function drawChannel(prepared: PreparedChannel, x: LinearScale) {
  const { channel, y } = prepared;
  const key = placementKey(x) + ';' + placementKey(y);
  const known = drawnLanes.get(prepared.samples);
  const lane = known?.key === key ? known.lane : readLane(prepared, x);
  if (lane !== known?.lane) drawnLanes.set(prepared.samples, { key, lane });
  return {
    channel,
    x,
    y,
    axis: prepared.axis,
    /** Writes an amplitude, or a difference of two, in the channel's units. */
    writeY: prepared.writeY,
    source: prepared.samples,
    measured: prepared.measured,
    baseline: channel.baseline,
    points: (channel.points ?? []).filter((p) => Number.isFinite(p.y) && Number.isFinite(p.x)),
    ...lane,
  };
}

export type DrawnChannel = ReturnType<typeof drawChannel>;

export interface LinkedChartReading {
  channelId: LinkedChartChannel['id'];
  /** Full-resolution readings at A and B. Interpolated values carry interpolated: true. */
  samples: readonly [LinkedChartCursorSample | null, LinkedChartCursorSample | null];
  /** Signed amplitude difference B minus A, in this channel's units. */
  deltaY: number | null;
  /** Full-resolution peak-to-peak amplitude over the visible x range. */
  peakToPeak: number | null;
}

export interface LinkedChartReadout {
  /** Absolute separation in the host's x units, also for logarithmic axes. */
  deltaX: number;
  channels: readonly LinkedChartReading[];
}

/** The written value of a channel at `x`, marked where it is interpolated, or `null` without one. */
export function writeReading(lane: DrawnChannel, x: number): string | null {
  const sample = readCursorSample(lane, x);
  if (sample?.y === null || sample?.y === undefined) return null;
  return (sample.interpolated ? '≈ ' : '') + lane.writeY(sample.y);
}

export function readDisplayedSample(lane: DrawnChannel, at: number) {
  return at >= lane.x.domain[0] && at <= lane.x.domain[1]
    ? findNearestSample(lane.line.displayed, at, lane.x)
    : null;
}

export function readCursors(
  lanes: readonly DrawnChannel[],
  cursors: ScaleInterval,
): LinkedChartReadout {
  return {
    deltaX: Math.abs(cursors[1] - cursors[0]),
    channels: lanes.map((lane) => {
      const { channel, measurements } = lane;
      const a = readCursorSample(lane, cursors[0]);
      const b = readCursorSample(lane, cursors[1]);
      return {
        channelId: channel.id,
        samples: [a, b],
        peakToPeak: measurements.peakToPeak,
        deltaY:
          a?.y !== null && a?.y !== undefined && b?.y !== null && b?.y !== undefined
            ? b.y - a.y
            : null,
      };
    }),
  };
}
