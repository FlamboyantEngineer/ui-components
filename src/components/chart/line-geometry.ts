// The lines, areas and points of a line chart and its scales (specs/CHART.md).

import type { Key } from '../../core/props.js';
import { clamp } from '../../utils/clamp.js';
import type { LinearScale, ScaleTick } from '../../utils/linear-scale.js';
import { requireDefined } from '../../utils/require-defined.js';
import { withAxisFormat } from './chart-format.js';
import { readPlaceIdentity, toPlaceIdentity, toValueIdentity } from './chart-identity.js';
import {
  type ChartBox,
  type ChartMargin,
  countTicks,
  createBoundedScale,
  resolvePlotBox,
  roundCoordinate,
} from './chart-layout.js';
import { isDenseRun, sampleRun } from './line-sampling.js';
import {
  createLineXAxis,
  createLineXReader,
  type LineChartX,
  type LineXAxis,
  type LineXReader,
} from './line-x-axis.js';

/** One value of a line chart's series. */
export interface LineChartPoint {
  /** Where the value sits along the x axis: an ISO 8601 date or date-time, or a number. */
  x: LineChartX;
  /** The value, or `null` when it is missing; a missing value or one that is not a finite number breaks the line. */
  y: number | null;
}

/** A drawn series: its position among the chart's series and its points. */
interface LineGeometrySeries {
  series: number;
  /** The series' id, which keys its line and points across reorders. */
  id: Key;
  points: readonly LineChartPoint[];
}

export interface LineGeometryInput {
  /** The series drawn, without the hidden ones. */
  series: readonly LineGeometrySeries[];
  width: number;
  height: number;
  margin: ChartMargin;
  /** The value at the bottom edge. Defaults to a nice value at or below zero and the lowest value. */
  minValue?: number | undefined;
  /** The value at the top edge. Defaults to a nice value at or above zero and the highest value. */
  maxValue?: number | undefined;
  timeZone: string;
  locale: string;
  /**
   * Reads the x values. Defaults to a reader made for `series`; the chart passes one it keeps while
   * its series and time zone stay, so a new box size reads no date again.
   */
  readX?: LineXReader | undefined;
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /** Writes the value axis labels instead of `formatOptions`. */
  formatAxisValue?: ((value: number) => string) | undefined;
  /** Draws the line and area straight across missing values instead of breaking them there. */
  connectsMissing?: boolean | undefined;
  /**
   * Draws, per pixel column, only each run's first, lowest, highest and last value: every run with
   * `true`, none with `false`, and unset only a run with more points than twice the plot's width.
   */
  downsample?: boolean | undefined;
}

/** A drawn value. */
interface LinePoint {
  key: string;
  series: number;
  /** Its position among its series' drawn values, in x order. */
  index: number;
  /** Its read x, a number or a time, which keyboard moves between series compare. */
  position: number;
  at: LineChartX;
  value: number;
  x: number;
  y: number;
  /** Whether it is its run's only value, with no neighbour to draw a line to. */
  isAlone: boolean;
}

/** One series' line through its values, the area under it and its points. */
export interface LinePath {
  /** The series' id identity, stable while the series moves. */
  key: string;
  series: number;
  line: string;
  area: string;
  /** The values drawn as points: every drawn value, or the ones downsampling keeps. */
  points: LinePoint[];
  /** Every drawn value, kept or not, for the summary. */
  values: number[];
  /** A drawn value by its key, kept or not. */
  findValue: (key: string) => Omit<LinePoint, 'index'> | undefined;
}

export interface LineGeometry {
  lines: LinePath[];
  xAxis: LineXAxis;
  /** Values to positions along the value axis. */
  values: LinearScale;
  yTicks: Array<ScaleTick<number>>;
  plot: ChartBox;
}

const xTickSpacing = 80;
const yTickSpacing = 40;

/** The automatic value extent covers only points drawn: those whose x the axis can read. */
function findValueDomain(input: LineGeometryInput): [number, number] {
  const first = input.series.find(({ points }) => points.length > 0)?.points[0];
  const readX = input.readX ?? createLineXReader(input.series, input.timeZone);
  // The kind follows the first value, as the x axis's does.
  const read = (x: LineChartX) => (typeof x === typeof first?.x ? readX(x) : Number.NaN);
  // One pass, each x read once, with no copy of the points.
  let min = 0;
  let max = 0;
  for (const { points } of input.series) {
    for (const { x, y } of points) {
      if (y === null || !Number.isFinite(y) || !Number.isFinite(read(x))) continue;
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  }
  const low = input.minValue ?? min;
  const high = input.maxValue ?? max;
  return low === high ? [low, low + 1] : [low, high];
}

/** Path data through runs of points, split where a value is missing. */
function toPaths(runs: readonly LinePoint[][], baseline: number) {
  const paths = runs.map((run) =>
    run.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x},${y}`).join(''),
  );
  const line = paths.join('');
  const area = runs
    .map((run, index) => {
      return `${paths[index]}L${requireDefined(run.at(-1)).x},${baseline}L${requireDefined(run[0]).x},${baseline}Z`;
    })
    .join('');
  return { line, area };
}

/** A value placed on the plot, before it is kept or named. */
type PlacedValue = Omit<LinePoint, 'key' | 'index' | 'isAlone'> & { repeat: number };

/** A series' readable values in x order, split into runs at missing values, with every value. */
function placeSeries(
  { series, points }: LineGeometrySeries,
  scales: { xAxis: LineXAxis; y: (value: number) => number; connectsMissing: boolean },
) {
  // Each x is read once before the sort, not again in the comparator; points already in x order,
  // as dense series usually are, skip the sort.
  const read = points
    .map((point) => {
      const { x } = point;
      return { point, x, at: scales.xAxis.read(x) };
    })
    .filter(({ at }) => Number.isFinite(at));
  const isOrdered = read.every(
    (entry, index) => index === 0 || (read[index - 1]?.at ?? entry.at) <= entry.at,
  );
  const ordered = isOrdered ? read : read.sort((a, b) => a.at - b.at);
  const runs: PlacedValue[][] = [[]];
  const values: number[] = [];
  // The sort is stable and equal places sit together, so a repeat counts on from the one before.
  let repeat = 0;
  let previous = Number.NaN;
  for (const { point, x, at } of ordered) {
    repeat = at === previous ? repeat + 1 : 0;
    previous = at;
    const value = point.y;
    if (value === null || !Number.isFinite(value)) {
      if (!scales.connectsMissing) runs.push([]);
      continue;
    }
    values.push(value);
    requireDefined(runs.at(-1)).push({
      series,
      repeat,
      position: at,
      at: x,
      value,
      x: roundCoordinate(scales.xAxis.mapPosition(at)),
      y: roundCoordinate(scales.y(value)),
    });
  }
  return { runs: runs.filter((run) => run.length > 0), values };
}

/**
 * One series laid out: its placed runs, downsampled where asked or dense, then named and numbered
 * along the series, so the arrow keys step through the kept points. Only kept values are named.
 */
function layOutSeries(
  entry: LineGeometrySeries,
  scales: {
    xAxis: LineXAxis;
    y: (value: number) => number;
    connectsMissing: boolean;
    downsample: boolean | undefined;
    plotWidth: number;
  },
) {
  const { runs, values } = placeSeries(entry, scales);
  // Unset, only a run with more points than twice the plot's width is sampled.
  const { downsample, plotWidth } = scales;
  const kept = runs.map((run) =>
    (downsample ?? isDenseRun(run, plotWidth)) ? sampleRun(run) : run,
  );
  const toKey = ({ position, repeat }: PlacedValue) =>
    toValueIdentity(entry.id, toPlaceIdentity(position, repeat));
  let index = 0;
  const named = kept.map((run) =>
    run.map((value) => {
      const { repeat: _, ...placed } = value;
      return { ...placed, key: toKey(value), index: index++, isAlone: run.length === 1 };
    }),
  );
  const findValue = (key: string) => {
    // Compared as numbers: writing an identity for each value would cost far more.
    const at = readPlaceIdentity(key, entry.id);
    if (!at) return undefined;
    for (const run of runs) {
      const value = run.find(
        ({ position, repeat }) => position === at.place && repeat === at.repeat,
      );
      if (value) return { ...value, key, isAlone: run.length === 1 };
    }
    return undefined;
  };
  return { runs: named, points: named.flat(), values, findValue };
}

/** The value axis, also used to measure tick labels before laying out paths. */
export function createLineValueScale(input: LineGeometryInput, plot: ChartBox): LinearScale {
  const scale = createBoundedScale(
    {
      domain: findValueDomain(input),
      range: [plot.bottom, plot.top],
      clamp: true,
      tickCount: countTicks(plot.bottom - plot.top, yTickSpacing),
      locale: input.locale,
      formatOptions: input.formatOptions,
    },
    { low: input.minValue, high: input.maxValue },
  );
  return withAxisFormat(scale, input.formatAxisValue);
}

/**
 * Lays series out in a box: x along a time or linear axis across the readable x values, and
 * values along a value axis (higher values higher up). Points whose x cannot be read are left out;
 * a missing value (`null`) or one that is not a finite number breaks the line and the area, unless
 * `connectsMissing` draws across it. The area fills toward zero or the edge nearest it. Coordinates are rounded to two decimals.
 */
export function resolveLineGeometry(
  input: LineGeometryInput,
  valueScale?: LinearScale,
): LineGeometry {
  const plot = resolvePlotBox(input.width, input.height, input.margin);
  const readX = input.readX ?? createLineXReader(input.series, input.timeZone);
  const xAxis = createLineXAxis({
    read: readX,
    values: input.series.flatMap(({ points }) => points.map((point) => point.x)),
    range: [plot.left, plot.right],
    tickCount: countTicks(plot.right - plot.left, xTickSpacing),
    timeZone: input.timeZone,
    locale: input.locale,
  });
  const values = valueScale ?? createLineValueScale({ ...input, readX }, plot);
  const [low, high] = [Math.min(...values.domain), Math.max(...values.domain)];
  const baseline = roundCoordinate(values.map(clamp(0, low, high)));
  const lines = input.series.map((entry) => {
    const {
      runs,
      points,
      values: drawnValues,
      findValue,
    } = layOutSeries(entry, {
      xAxis,
      y: values.map,
      connectsMissing: input.connectsMissing ?? false,
      downsample: input.downsample,
      plotWidth: plot.right - plot.left,
    });
    return {
      key: toValueIdentity(entry.id),
      series: entry.series,
      ...toPaths(runs, baseline),
      points,
      values: drawnValues,
      findValue,
    };
  });
  return { lines, xAxis, values, yTicks: values.ticks(), plot };
}
