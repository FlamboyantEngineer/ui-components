import type { LinearScale, ScaleInterval } from '../../utils/linear-scale.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { type LinkedChartCursorSample, readCursorSample } from './cursor-sampling.js';
import {
  drawBand,
  drawTrace,
  findChannelExtent,
  findNearestSample,
  type LinkedChartChannel,
  measureChannel,
  orderSamples,
  sliceSamples,
} from './linked-channel.js';
import {
  type ChartAxisScale,
  createNumericAxis,
  findAxisExtent,
  isAxisRange,
  isAxisValue,
} from './numeric-axis.js';

/** The plot's top edge in each layout. An overlay leaves room for its axis titles. */
const plotTop = { stacked: 12, overlay: 24 } as const;

export type LinkedChartLayout = keyof typeof plotTop;

function resolveDomain(channel: LinkedChartChannel): ScaleInterval {
  const kind = channel.yScale ?? 'linear';
  return channel.yRange && isAxisRange(channel.yRange, kind)
    ? channel.yRange
    : findChannelExtent(channel);
}

/** Overlay channels share an axis only when they name it and agree on unit and scale. */
function axisKey(channel: LinkedChartChannel, layout: LinkedChartLayout) {
  if (layout === 'stacked' || channel.yAxis === undefined)
    return JSON.stringify(['channel', toKeyIdentity(channel.id)]);
  return JSON.stringify([
    'axis',
    toKeyIdentity(channel.yAxis),
    channel.unit ?? '',
    channel.yScale ?? 'linear',
  ]);
}

/** One numeric axis per group of channels. A shared axis spans every member's domain. */
export function prepareAxes(
  channels: readonly LinkedChartChannel[],
  { height, layout }: { height: number; layout: LinkedChartLayout },
) {
  const groups = new Map<string, LinkedChartChannel[]>();
  for (const channel of channels) {
    const key = axisKey(channel, layout);
    groups.set(key, [...(groups.get(key) ?? []), channel]);
  }
  return [...groups.entries()].map(([key, members]) => {
    const [first] = members as [LinkedChartChannel, ...LinkedChartChannel[]];
    const domains = members.map(resolveDomain);
    const y = createNumericAxis({
      domain: [Math.min(...domains.map((d) => d[0])), Math.max(...domains.map((d) => d[1]))],
      range: [height - 28, plotTop[layout]],
      kind: first.yScale ?? 'linear',
      format: first.formatY,
      tickCount: 4,
    });
    return { key, y, members };
  });
}

export type LinkedChartAxis = ReturnType<typeof prepareAxes>[number];

function prepareChannel(channel: LinkedChartChannel, axis: LinkedChartAxis) {
  const kind = channel.yScale ?? 'linear';
  const samples = orderSamples(channel.samples);
  return {
    channel,
    y: axis.y,
    axis: axis.key,
    samples,
    measured: samples.filter((p) => isAxisValue(p.y ?? NaN, kind)),
    reference: orderSamples(channel.reference ?? []),
    band: orderSamples(channel.band?.map((p) => ({ ...p, y: null })) ?? []),
  };
}

/** Channels in caller order, each with the axis of its group. */
export function prepareChannels(
  channels: readonly LinkedChartChannel[],
  options: { height: number; layout: LinkedChartLayout },
) {
  const axes = prepareAxes(channels, options);
  const byChannel = new Map(axes.flatMap((axis) => axis.members.map((c) => [c, axis] as const)));
  return {
    axes,
    channels: channels.flatMap((c) => {
      const axis = byChannel.get(c);
      return axis ? [prepareChannel(c, axis)] : [];
    }),
  };
}

export type PreparedChannel = ReturnType<typeof prepareChannel>;

/** Scan the original grid once per capture, including comparison-only and band-only channels. */
export function getCaptureDomain(channels: readonly LinkedChartChannel[], kind: ChartAxisScale) {
  let hasData = false;
  function* coordinates() {
    for (const channel of channels) {
      const validY = (value: number | null | undefined) =>
        isAxisValue(value ?? NaN, channel.yScale ?? 'linear');
      for (const p of channel.samples) {
        if (!isAxisValue(p.x, kind)) continue;
        if (
          validY(p.y) ||
          (validY(p.lower) && validY(p.upper) && Number(p.lower) <= Number(p.upper))
        )
          hasData = true;
        yield p.x;
      }
      for (const p of channel.reference ?? []) {
        if (!isAxisValue(p.x, kind)) continue;
        if (validY(p.y)) hasData = true;
        yield p.x;
      }
      for (const p of channel.band ?? []) if (isAxisValue(p.x, kind)) yield p.x;
    }
  }
  const extent = findAxisExtent(coordinates(), kind);
  return { hasData, extent };
}

export function drawChannel(prepared: PreparedChannel, x: LinearScale) {
  const { channel, y } = prepared;
  const samples = sliceSamples(prepared.samples, x.domain);
  const visible = samples.filter((p) => Number.isFinite(x.map(p.x)));
  const line = drawTrace(samples, x, y);
  const comparison = drawTrace(sliceSamples(prepared.reference, x.domain), x, y);
  return {
    channel,
    x,
    y,
    line,
    source: prepared.samples,
    measured: prepared.measured,
    reference: comparison.path,
    band: [drawBand(samples, x, y), drawBand(sliceSamples(prepared.band, x.domain), x, y)]
      .filter(Boolean)
      .join(' '),
    baseline: channel.baseline,
    points: (channel.points ?? []).filter((p) => Number.isFinite(p.y) && Number.isFinite(p.x)),
    measurements: measureChannel(visible, channel, x.domain),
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
        deltaY: a?.y != null && b?.y != null ? b.y - a.y : null,
      };
    }),
  };
}
