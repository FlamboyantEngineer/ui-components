import {
  findNearestSample,
  findStart,
  type LinkedChartChannel,
  type LinkedChartSample,
} from './linked-channel.js';
import type { DrawnChannel } from './linked-model.js';
import { type ChartAxisScale, createNumericAxis } from './numeric-axis.js';
import { orderChannel } from './ordered-channel.js';

/** An exact acquired sample, or an estimate between consecutive measurements. */
export interface LinkedChartCursorSample extends LinkedChartSample {
  interpolated?: true;
  /** A state channel's state there, an index into its `states`; `y` is the level it draws at. */
  state?: number | undefined;
}

export const cursorSnapRadius = 8;

/** A plot gesture uses that channel's grid. A table edit can snap to any linked channel. */
export function snapCursorX(lanes: readonly DrawnChannel[], at: number) {
  let closest = at;
  let distance = Infinity;
  for (const { measured, measurements, x } of lanes) {
    const [low, high] = x.domain;
    const grid = at >= low && at <= high ? measurements.samples : measured;
    const sample = findNearestSample(grid, at, x);
    if (!sample) continue;
    const gap = Math.abs(x.map(sample.x) - x.map(at));
    if (gap <= cursorSnapRadius && (gap < distance || (gap === distance && sample.x < closest))) {
      closest = sample.x;
      distance = gap;
    }
  }
  return closest;
}

/** Unit conversion and index × sample period can round the same coordinate differently. */
function acquiredCoordinate(at: number, before?: LinkedChartSample, after?: LinkedChartSample) {
  const nearest = at - (before?.x ?? -Infinity) < (after?.x ?? Infinity) - at ? before : after;
  return nearest && Math.abs(nearest.x - at) <= Math.abs(at) * Number.EPSILON
    ? nearest.x
    : undefined;
}

/**
 * A state channel's state holds from its sample to the next: the sample at or before `at`, unless
 * that is a gap or `at` lies past the newest sample of every channel.
 */
function readHeldSample(
  source: readonly LinkedChartCursorSample[],
  at: number,
  hold: number | undefined,
): LinkedChartCursorSample | null {
  if (hold !== undefined && at > hold) return null;
  let index = findStart(source, at);
  if (source[index]?.x !== at) index--;
  while (source[index + 1]?.x === at) index++;
  const held = source[index];
  return held && (held.state !== undefined || held.value !== undefined) ? held : null;
}

/** Evaluate the segment in plotted coordinates, including logarithmic axes and explicit breaks. */
export function readSourceSample(
  lane: Pick<DrawnChannel, 'x' | 'y' | 'source' | 'measured'> &
    Partial<Pick<DrawnChannel, 'model' | 'hold'>>,
  at: number,
): LinkedChartCursorSample | null {
  const { x, y, source, measured } = lane;
  if (lane.model) return Number.isFinite(x.map(at)) ? readHeldSample(source, at, lane.hold) : null;
  const next = findStart(source, at);
  const a = source[next - 1];
  const b = source[next];
  if (!Number.isFinite(x.map(at))) return null;
  const coordinate = acquiredCoordinate(at, a, b);
  if (coordinate !== undefined) {
    const exact = measured[findStart(measured, coordinate)];
    return exact?.x === coordinate ? exact : null;
  }
  if (!a || !b || a.y === null || b.y === null) return null;
  const start = x.map(a.x);
  const fraction = (x.map(at) - start) / (x.map(b.x) - start);
  const left = y.map(a.y);
  const value = y.invert(left + fraction * (y.map(b.y) - left));
  return Number.isFinite(value) ? { x: at, y: value, interpolated: true } : null;
}

/** Readout rows outside the visible range have no reading. Differential bindings use the source. */
export function readCursorSample(lane: DrawnChannel, at: number) {
  return at >= lane.x.domain[0] && at <= lane.x.domain[1] ? readSourceSample(lane, at) : null;
}

/** Interpolation only needs each axis's shape: equal steps, or equal ratios on a log axis. */
function shapeOf(kind: ChartAxisScale) {
  return createNumericAxis({ kind, domain: kind === 'log' ? [1, 10] : [0, 1], range: [0, 1] });
}

/**
 * The reading a cursor at `x` shows for `channel`, whatever the view: the acquired sample, or an
 * estimate between its neighbors along the plotted segment marked `interpolated`. Null across a
 * gap, outside the samples or off a logarithmic axis.
 */
export function sampleLinkedChannel(
  channel: LinkedChartChannel,
  x: number,
  xScale: ChartAxisScale = 'linear',
): LinkedChartCursorSample | null {
  const kind = channel.yScale ?? 'linear';
  const { samples, measured, states } = orderChannel(channel);
  const shapes = { x: shapeOf(xScale), y: shapeOf(states ? 'linear' : kind) };
  return readSourceSample({ source: samples, measured, model: states, ...shapes }, x);
}
