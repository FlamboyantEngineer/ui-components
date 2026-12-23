'use client';

// What a scatter chart draws and says: its geometry, table and summary.

import { useCallback, useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import type { ChartTable } from './chart.js';
import { isFiniteNumber, toDatum } from './chart-format.js';
import type { ChartBox } from './chart-layout.js';
import { useValueSummary } from './chart-summary.js';
import type { ScatterChartProps, ScatterChartSeries } from './scatter-chart.js';
import {
  createScatterScale,
  isDrawnPoint,
  resolveScatterGeometry,
  type ScatterGeometryInput,
} from './scatter-geometry.js';
import { readTickLabels, useMeasuredGeometry } from './use-chart-box.js';
import type { ValueFormat } from './value-format.js';

const scatterSteps = {
  margin: { top: 8, right: 24, bottom: 24 },
  createValues: (input: ScatterGeometryInput, plot: ChartBox) =>
    createScatterScale(input, plot, 'y'),
  readLabels: readTickLabels,
  resolve: resolveScatterGeometry,
};

type Bounds = Pick<ScatterGeometryInput, 'minX' | 'maxX' | 'minY' | 'maxY'>;

/** How an observation's coordinates are written in its name, tooltip and the table. */
export interface ScatterWriters {
  x: (value: number) => string;
  y: (mark: { series: number; at: number; value: number }) => string;
}

/** Every y and every x of a scatter chart's series, for their number formats. */
export const readScatterValues = (series: readonly ScatterChartSeries[]) =>
  series.flatMap(({ points }) => points.map((point) => point.y));
export const readScatterPlaces = (series: readonly ScatterChartSeries[]) =>
  series.flatMap(({ points }) => points.map((point) => point.x));

/** The writers of x and y: the caller's formatters, else the number format. */
export function createScatterWriters(options: {
  series: readonly ScatterChartSeries[];
  /** Writes y values. */
  format: ValueFormat;
  /** Writes x values. */
  formatX: ValueFormat;
  formatValue: ScatterChartProps['formatValue'];
  formatAxisValue: ScatterChartProps['formatAxisValue'];
}): ScatterWriters {
  const { series, format, formatX, formatValue, formatAxisValue } = options;
  return {
    x: formatAxisValue ? (value) => formatAxisValue(value, 'x') : (value) => formatX.format(value),
    y: (mark) => (formatValue ? formatValue(toDatum(series, mark)) : format.format(mark.value)),
  };
}

/** Every observation of every series, hidden ones included, one row each in the given order. */
function toScatterTable(
  series: readonly ScatterChartSeries[],
  text: { point: string; series: string; x: string; y: string },
  writers: ScatterWriters,
): ChartTable {
  return {
    columns: [text.point, text.series, text.x, text.y],
    rows: series.flatMap((entry, index) =>
      entry.points.map((point) => [
        point.label ?? String(point.id),
        entry.label,
        isFiniteNumber(point.x) ? writers.x(point.x) : '',
        // A y without a readable x keeps its row; its datum's `at` is then not a number.
        isFiniteNumber(point.y)
          ? writers.y({ series: index, at: point.x ?? Number.NaN, value: point.y })
          : '',
      ]),
    ),
  };
}

interface ScatterChartModelInput {
  element: Element | null;
  series: readonly ScatterChartSeries[];
  hidden: ReadonlySet<Key>;
  box: { width: number; height: number };
  bounds: Bounds;
  format: ValueFormat;
  formatOptions: Intl.NumberFormatOptions | undefined;
  formatAxisValue: ScatterChartProps['formatAxisValue'];
  writers: ScatterWriters;
  axisNames: { x: string; y: string };
}

/** The shown series laid out, the summary of their y values, and the table, built when shown. */
export function useScatterChartModel(input: ScatterChartModelInput) {
  const { element, series, hidden, box, bounds, format, formatOptions, axisNames } = input;
  const { formatAxisValue, writers } = input;
  const strings = useText(contentStrings, dashboardStrings);
  const drawn = useMemo(
    () =>
      series
        .map((entry, index) => ({ series: index, points: entry.points, id: entry.id }))
        .filter((entry) => !hidden.has(entry.id)),
    [series, hidden],
  );
  const geometry = useMeasuredGeometry(
    element,
    { series: drawn, ...box, ...bounds, formatOptions, formatAxisValue },
    scatterSteps,
  );
  const values = useMemo(() => geometry.marks.map((mark) => mark.value), [geometry]);
  const generated = useValueSummary({
    values,
    series: drawn.length,
    format,
  });
  // Built only when the table view shows, and again only for new data or writing.
  const table = useCallback(
    () =>
      toScatterTable(
        series,
        { point: strings.chartPoint, series: strings.chartSeries, ...axisNames },
        writers,
      ),
    [series, strings, axisNames, writers],
  );
  const hasDrawn = drawn.some((entry) => entry.points.some(isDrawnPoint));
  return { geometry, generated, table, isEmpty: !hasDrawn };
}
