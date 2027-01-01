import type { Key } from '../../core/props.js';
import { findFirstIndex } from '../../utils/find-first-index.js';
import type { LinearScale, ScaleInterval } from '../../utils/linear-scale.js';
import { roundCoordinate } from './chart-layout.js';
import type { ChartHiddenKeysProps } from './chart-legend.js';
import { sampleRun } from './line-sampling.js';
import type {
  LinkedChartBus,
  LinkedChartSampling,
  LinkedChartState,
  LinkedChartStateStyle,
} from './linked-states.js';
import { type ChartAxisScale, findAxisExtent, isAxisValue } from './numeric-axis.js';
import { clipLine, clipOutline, getClipBox } from './plot-clip.js';

export interface LinkedChartSample {
  /** Numeric x coordinate in host units. */
  x: number;
  /** Measured amplitude. Null or nonfinite values break the measured line. */
  y: number | null;
  /** Lower and upper bounds of a sampled error band at x. */
  lower?: number | undefined;
  upper?: number | undefined;
  /** A bus channel's value at x, written in its radix; `y` is then left out. */
  value?: number | bigint | undefined;
}

/** A host-placed, read-only annotation in the channel's source coordinates. */
export interface LinkedChartPoint {
  id: Key;
  label: string;
  x: number;
  y: number;
}

/** Limits of an acceptance band at one x coordinate, sampled independently of the measurement. */
export interface LinkedChartBandSample {
  x: number;
  lower: number;
  upper: number;
}

export type LinkedChartLayer = 'measured' | 'reference' | 'envelope' | 'baseline' | 'threshold';

/** A channel's legend. Each named layer can be toggled independently of the other channels. */
export interface LinkedChartLegend extends ChartHiddenKeysProps {
  labels: Partial<Record<LinkedChartLayer, string>>;
}

export interface LinkedChartChannel {
  legend?: LinkedChartLegend | undefined;
  points?: readonly LinkedChartPoint[] | undefined;
  id: Key;
  label: string;
  unit?: string | undefined;
  samples: readonly LinkedChartSample[];
  /** Optional comparison trace, sampled on its own x grid. */
  reference?: readonly LinkedChartSample[] | undefined;
  yScale?: ChartAxisScale | undefined;
  yRange?: ScaleInterval | undefined;
  formatY?: ((value: number) => string) | undefined;
  /** Level in amplitude units used for rising and falling crossing placement. */
  threshold?: number | undefined;
  /** Horizontal level in amplitude units, such as the signal's resting value. */
  baseline?: number | undefined;
  /** Acceptance band sampled on its own x grid, drawn with the sample bounds as the envelope. */
  band?: readonly LinkedChartBandSample[] | undefined;
  /** In the overlay layout, channels naming the same axis with the same unit and scale share it. */
  yAxis?: Key | undefined;
  /**
   * Makes a state channel: each sample's `y` is the index of its state, held until the next sample;
   * any other `y` is a gap. A bus's states name its marks, such as a start or an acknowledgement.
   */
  states?: readonly LinkedChartState[] | undefined;
  /** `steps` (the default) or `segments`. A bus always draws segments. */
  stateStyle?: LinkedChartStateStyle | undefined;
  /** `shown` writes state names in the runs they fit; `hidden` leaves them to the readings. */
  stateNames?: 'shown' | 'hidden' | undefined;
  /** Makes a bus: a sample with a `value` is a word, one with a state's `y` a mark, else idle. */
  bus?: LinkedChartBus | undefined;
  /** Marks where the channel is read: at the edges of another channel, its clock. */
  sampling?: LinkedChartSampling | undefined;
}

/** The readable samples in x order. A capture usually is, and then skips the sort. */
export function orderSamples(samples: readonly LinkedChartSample[]) {
  const readable = samples.filter((p) => Number.isFinite(p.x));
  let last = -Infinity;
  const isOrdered = readable.every(({ x }) => {
    const follows = x >= last;
    last = x;
    return follows;
  });
  return isOrdered ? readable : readable.sort((a, b) => a.x - b.x);
}

export function findChannelExtent(channel: LinkedChartChannel): ScaleInterval {
  function* values() {
    for (const p of channel.samples) {
      yield p.y ?? Number.NaN;
      yield p.lower ?? Number.NaN;
      yield p.upper ?? Number.NaN;
    }
    for (const p of channel.reference ?? []) yield p.y ?? Number.NaN;
    for (const p of channel.band ?? []) {
      yield p.lower;
      yield p.upper;
    }
    yield channel.baseline ?? Number.NaN;
  }
  return findAxisExtent(values(), channel.yScale ?? 'linear');
}

export function findStart(samples: readonly LinkedChartSample[], x: number) {
  return findFirstIndex(samples.length, (at) => !((samples[at]?.x ?? Infinity) < x));
}

/** Keep a neighbor on either edge so a segment crossing the viewport clips continuously. */
export function sliceSamples(samples: readonly LinkedChartSample[], range: ScaleInterval) {
  const first = Math.max(0, findStart(samples, range[0]) - 1);
  let end = findStart(samples, range[1]);
  while (samples[end]?.x === range[1]) end++;
  return samples.slice(first, end + 1);
}

interface DrawnSample {
  x: number;
  y: number;
  sample: LinkedChartSample;
}

function toPath(points: ReadonlyArray<Pick<DrawnSample, 'x' | 'y'>>) {
  return points
    .map((p, i) => (i === 0 ? 'M' : 'L') + roundCoordinate(p.x) + ',' + roundCoordinate(p.y))
    .join(' ');
}

/**
 * Split at missing data before pixel reduction, and cut each run at the plot's edges after it.
 * Retain source objects for the cursor readout.
 */
export function drawTrace(samples: readonly LinkedChartSample[], x: LinearScale, y: LinearScale) {
  let run: DrawnSample[] = [];
  const paths: string[] = [];
  const displayed: LinkedChartSample[] = [];
  const box = getClipBox(x, y);
  const flush = () => {
    const kept = sampleRun(run);
    for (const piece of clipLine(kept, box))
      paths.push(toPath(piece) + (piece.length === 1 ? ' l0,0' : ''));
    for (const p of kept) {
      if (p.x >= x.range[0] && p.x <= x.range[1] && p.y <= y.range[0] && p.y >= y.range[1])
        displayed.push(p.sample);
    }
    run = [];
  };
  for (const sample of samples) {
    const px = x.map(sample.x);
    const py = y.map(sample.y ?? Number.NaN);
    if (Number.isFinite(px) && Number.isFinite(py)) run.push({ x: px, y: py, sample });
    else flush();
  }
  flush();
  return { path: paths.join(' '), displayed };
}

export function drawBand(samples: readonly LinkedChartSample[], x: LinearScale, y: LinearScale) {
  let upper: DrawnSample[] = [];
  let lower: DrawnSample[] = [];
  const paths: string[] = [];
  const box = getClipBox(x, y);
  const flush = () => {
    if (upper.length) {
      const kept = new Set([...sampleRun(upper), ...sampleRun(lower)].map((p) => p.sample));
      const top = upper.filter((p) => kept.has(p.sample));
      const bottom = lower.filter((p) => kept.has(p.sample)).reverse();
      const outline = clipOutline([...top, ...bottom], box);
      if (outline.length) paths.push(toPath(outline) + ' Z');
    }
    upper = [];
    lower = [];
  };
  for (const sample of samples) {
    if (sample.lower === undefined || sample.upper === undefined) {
      flush();
      continue;
    }
    const px = x.map(sample.x);
    const top = y.map(sample.upper);
    const bottom = y.map(sample.lower);
    if (![px, top, bottom].every(Number.isFinite) || top > bottom) {
      flush();
      continue;
    }
    upper.push({ x: px, y: top, sample });
    lower.push({ x: px, y: bottom, sample });
  }
  flush();
  return paths.join(' ');
}

export function findNearestSample(
  samples: readonly LinkedChartSample[],
  x: number,
  axis: LinearScale,
) {
  const index = findStart(samples, x);
  const before = samples[index - 1];
  const after = samples[index];
  if (!before || !after) return after ?? before ?? null;
  const at = axis.map(x);
  return at - axis.map(before.x) <= axis.map(after.x) - at ? before : after;
}

/** Analyze source samples in order. A threshold crossing can fall between two acquired samples. */
export function measureChannel(
  samples: readonly LinkedChartSample[],
  options: {
    channel: LinkedChartChannel;
    /** The channel's band, already in order. */
    band: readonly LinkedChartSample[];
    range: ScaleInterval;
  },
) {
  const { channel, band, range } = options;
  const values = samples.filter(
    (p) =>
      p.x >= range[0] &&
      p.x <= range[1] &&
      p.y !== null &&
      isAxisValue(p.y, channel.yScale ?? 'linear'),
  );
  const extremes = findExtremes(values);
  const outside = values.find((p) => validBandViolation(p) || isOutsideBand(band, p))?.x;
  let rising: number | undefined;
  let falling: number | undefined;
  let previous: LinkedChartSample | undefined;
  for (const p of samples) {
    if (p.y === null || !isAxisValue(p.y, channel.yScale ?? 'linear')) {
      previous = undefined;
      continue;
    }
    const crossing = findCrossing(previous, p, channel.threshold);
    if (crossing && crossing.x >= range[0] && crossing.x <= range[1]) {
      if (crossing.rising) rising ??= crossing.x;
      else falling ??= crossing.x;
    }
    previous = p;
  }
  return { ...extremes, rising, falling, outside, samples: values };
}

function findExtremes(values: readonly LinkedChartSample[]) {
  let min: LinkedChartSample | undefined;
  let max: LinkedChartSample | undefined;
  for (const sample of values) {
    if (sample.y === null) continue;
    if (sample.y < (min?.y ?? Infinity)) min = sample;
    if (sample.y > (max?.y ?? -Infinity)) max = sample;
  }
  return {
    min: min?.x,
    minSample: min,
    maxSample: max,
    max: max?.x,
    peakToPeak: spread(min?.y, max?.y),
  };
}

/** `high - low`, or null when either reading is missing. */
function spread(low: number | null | undefined, high: number | null | undefined) {
  if (low === null || low === undefined || high === null || high === undefined) return null;
  return high - low;
}

function validBandViolation(p: LinkedChartSample) {
  const { y, lower, upper } = p;
  return (
    y !== null &&
    lower !== undefined &&
    upper !== undefined &&
    Number.isFinite(lower) &&
    Number.isFinite(upper) &&
    lower <= upper &&
    (y < lower || y > upper)
  );
}

/** Interpolate the separately sampled band between its neighbors. Limits are inclusive. */
function isOutsideBand(band: readonly LinkedChartSample[], p: LinkedChartSample) {
  if (band.length === 0) return false;
  const index = findStart(band, p.x);
  const after = band[index];
  const before = after?.x === p.x ? after : band[index - 1];
  if (!before || !after || p.y === null) return false;
  const t = after.x === before.x ? 0 : (p.x - before.x) / (after.x - before.x);
  const at = (key: 'lower' | 'upper') =>
    Number(before[key]) + t * (Number(after[key]) - Number(before[key]));
  const lower = at('lower');
  const upper = at('upper');
  return lower <= upper && (p.y < lower || p.y > upper);
}

function findCrossing(
  a: LinkedChartSample | undefined,
  b: LinkedChartSample,
  level: number | undefined,
) {
  if (!a || a.y === null || b.y === null || level === undefined) return;
  const rising = a.y < level && b.y >= level;
  if (!rising && !(a.y > level && b.y <= level)) return;
  return { x: a.x + (b.x - a.x) * ((level - a.y) / (b.y - a.y)), rising };
}
