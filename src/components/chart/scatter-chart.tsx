'use client';

import { memo, useMemo } from 'react';
import { mergeClassNames } from '../../core/hooks.js';
import type { RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { readSizeProp } from '../../utils/number-props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { ChartEmpty, ChartFrame, type ChartSeries } from './chart.js';
import { ChartAxis } from './chart-axis.js';
import { type ChartFormatProps, toDatum } from './chart-format.js';
import { scatterChartHooks } from './chart-hooks.js';
import { useSeriesLegend } from './chart-legend.js';
import { ChartMarks, type ChartMarkShape, ChartPlot, useChartPoints } from './chart-points.js';
import { defaultChartHeight, type SeriesChartProps } from './chart-props.js';
import {
  createScatterWriters,
  readScatterPlaces,
  readScatterValues,
  type ScatterWriters,
  useScatterChartModel,
} from './scatter-chart-model.js';
import type { ScatterChartPoint, ScatterGeometry, ScatterMark } from './scatter-geometry.js';
import { useChartFrame } from './use-chart-box.js';

export type { ScatterChartPoint } from './scatter-geometry.js';
import { useValueFormat } from './use-value-format.js';

/** An axis's fixed ends, low then high; an `undefined` end follows the data. */
export type ScatterChartRange = readonly [low: number | undefined, high: number | undefined];

/** A scatter chart's axis, for writing its values. */
export type ScatterChartAxis = 'x' | 'y';

/** A series of a scatter chart: its observations, each with its own id. */
export interface ScatterChartSeries extends ChartSeries {
  points: readonly ScatterChartPoint[];
}

export interface ScatterChartProps
  extends
    Omit<SeriesChartProps, 'categoryLabel'>,
    Pick<ChartFormatProps<number>, 'formatValue' | 'renderTooltip'>,
    RefProps<HTMLDivElement> {
  /** The series, in the order of their color slots. */
  series: readonly ScatterChartSeries[];
  /** Names the x axis in each observation's name, its tooltip and the table. Defaults to `x`. */
  xLabel?: string | undefined;
  /** Names the y axis in each observation's name, its tooltip and the table. Defaults to `y`. */
  yLabel?: string | undefined;
  /**
   * The x values at the left and right edges. Each end defaults to a nice value at or beyond the
   * data's lowest or highest x.
   */
  xRange?: ScatterChartRange | undefined;
  /**
   * The y values at the bottom and top edges. Each end defaults to a nice value at or beyond the
   * data's lowest or highest y.
   */
  yRange?: ScatterChartRange | undefined;
  /**
   * Writes an axis's tick labels and, for `x`, each observation's x in its name, tooltip and the
   * table. Defaults to `formatOptions`. An observation's y is written by `formatValue`, whose
   * datum's `at` is its x.
   */
  formatAxisValue?: ((value: number, axis: ScatterChartAxis) => string) | undefined;
}

interface ScatterPlotProps {
  geometry: ScatterGeometry;
  width: number;
  height: number;
  series: readonly ScatterChartSeries[];
  writers: ScatterWriters;
  axisNames: { x: string; y: string };
  renderTooltip: ScatterChartProps['renderTooltip'];
}

/** An observation's name, and its coordinates for the tooltip. */
function createMarkText(options: {
  strings: TextOfModules<[typeof contentStrings, typeof dashboardStrings]>;
  series: readonly ScatterChartSeries[];
  writers: ScatterWriters;
  axisNames: ScatterPlotProps['axisNames'];
}) {
  const { strings, series, writers, axisNames } = options;
  const coordinates = (mark: ScatterMark) =>
    strings.chartCoordinates({
      xLabel: axisNames.x,
      x: writers.x(mark.at),
      yLabel: axisNames.y,
      y: writers.y(mark),
    });
  const name = (mark: ScatterMark) => {
    const seriesLabel = requireDefined(series[mark.series]).label;
    const { label } = mark.point;
    return label
      ? strings.chartValue(seriesLabel, label, coordinates(mark))
      : strings.chartPointValue(seriesLabel, coordinates(mark));
  };
  return { coordinates, name };
}

/**
 * The axes and the observations, each a focusable point named by its series and coordinates. It
 * skips a render while its inputs are unchanged.
 */
const ScatterPlot = /* @__PURE__ */ memo(function ScatterPlot(props: ScatterPlotProps) {
  const { geometry, width, height, series } = props;
  const { plot, marks, xScale, yScale } = geometry;
  const points = useChartPoints(marks);
  const strings = useText(contentStrings, dashboardStrings);
  const { writers, axisNames, renderTooltip } = props;
  const text = useMemo(
    () => createMarkText({ strings, series, writers, axisNames }),
    [strings, series, writers, axisNames],
  );
  // Each observation's name is written once per geometry, so a hover renders only what it changes.
  const shapes = useMemo(
    () =>
      marks.map((mark): ChartMarkShape => ({
        key: mark.key,
        element: 'circle',
        hooks: (isActive) =>
          scatterChartHooks.slot('point', {
            series: mark.series,
            tone: requireDefined(series[mark.series]).tone,
            active: isActive,
          }),
        label: text.name(mark),
        geometry: { cx: mark.x, cy: mark.y, r: 4 },
      })),
    [marks, series, text],
  );
  const active = marks.find((mark) => mark.key === points.activeKey);
  const activeSeries = active ? requireDefined(series[active.series]) : undefined;
  return (
    <ChartPlot
      width={width}
      height={height}
      points={points}
      tooltip={{
        title: active?.point.label ?? '',
        label: activeSeries?.label ?? '',
        series: active?.series ?? 0,
        tone: activeSeries?.tone,
        value: active ? text.coordinates(active) : '',
        content:
          active && renderTooltip
            ? renderTooltip({
                datum: toDatum(series, active),
                value: writers.y(active),
                at: writers.x(active.at),
              })
            : null,
      }}
    >
      <ChartAxis
        position="left"
        offset={plot.left}
        range={[plot.bottom, plot.top]}
        ticks={yScale.ticks()}
        gridLength={plot.right - plot.left}
      />
      <ChartAxis
        position="bottom"
        offset={plot.bottom}
        range={[plot.left, plot.right]}
        ticks={xScale.ticks()}
        gridLength={plot.bottom - plot.top}
      />
      <ChartMarks shapes={shapes} points={points} />
    </ChartPlot>
  );
});

/** The axes' names, one object while they stay, so the memoized plot is not drawn again. */
function useAxisNames(xLabel: string | undefined, yLabel: string | undefined) {
  const strings = useText(contentStrings, dashboardStrings);
  return useShallowStable({
    x: xLabel ?? strings.chartXAxis,
    y: yLabel ?? strings.chartYAxis,
  });
}

/**
 * A scatter chart of independent observations of one or more series on two numeric axes. Each
 * observation is a focusable point named by its series, its label and its coordinates, with a
 * tooltip; the legend shows and hides series, and the observations can be shown as a table.
 */
export function ScatterChart({
  label,
  series,
  xLabel,
  yLabel,
  height: heightProp,
  xRange,
  yRange,
  formatOptions,
  formatValue,
  formatAxisValue,
  renderTooltip,
  summary,
  showSummary,
  showLegend,
  hiddenKeys,
  defaultHiddenKeys,
  onHiddenKeysChange,
  className,
  ref,
  ...rest
}: ScatterChartProps) {
  const { width, element, frameRef } = useChartFrame(ref);
  const height = readSizeProp(heightProp, defaultChartHeight, 'ScatterChart height');
  const format = useValueFormat(formatOptions, series, readScatterValues);
  const formatX = useValueFormat(formatOptions, series, readScatterPlaces);
  const { hidden, legend } = useSeriesLegend(series, {
    showLegend,
    hiddenKeys,
    defaultHiddenKeys,
    onHiddenKeysChange,
  });
  const axisNames = useAxisNames(xLabel, yLabel);
  const writers = useMemo(
    () => createScatterWriters({ series, format, formatX, formatValue, formatAxisValue }),
    [series, format, formatX, formatValue, formatAxisValue],
  );
  const model = useScatterChartModel({
    element,
    series,
    hidden,
    box: { width, height },
    bounds: { minX: xRange?.[0], maxX: xRange?.[1], minY: yRange?.[0], maxY: yRange?.[1] },
    format,
    formatOptions,
    formatAxisValue,
    writers,
    axisNames,
  });
  return (
    <ChartFrame
      followsWidth
      {...rest}
      ref={frameRef}
      isEmpty={model.isEmpty}
      className={mergeClassNames(scatterChartHooks.className, className)}
      label={label}
      summary={summary ?? model.generated}
      showSummary={showSummary}
      table={model.table}
      legend={legend}
    >
      {model.isEmpty ? (
        <ChartEmpty />
      ) : (
        <ScatterPlot
          geometry={model.geometry}
          width={width}
          height={height}
          series={series}
          writers={writers}
          axisNames={axisNames}
          renderTooltip={renderTooltip}
        />
      )}
    </ChartFrame>
  );
}
