'use client';

import { memo, type ReactNode, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { ChartFrame, type ChartProps, type ChartSeries, type ChartViewProps } from './chart.js';
import { ChartAxis } from './chart-axis.js';
import { type ChartFormatProps, toDatum } from './chart-format.js';
import { chartHooks, scatterChartHooks } from './chart-hooks.js';
import {
  type ChartHiddenKeysProps,
  ChartLegend,
  hasLegendByDefault,
  useHiddenKeys,
} from './chart-legend.js';
import { ChartMarks, type ChartMarkShape, ChartPlot, useChartPoints } from './chart-points.js';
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
    BaseProps,
    AriaLabellingProps,
    ChartViewProps,
    Pick<ChartProps, 'legendPlacement'>,
    ChartHiddenKeysProps,
    Pick<ChartFormatProps<number>, 'formatValue' | 'renderTooltip'>,
    RefProps<HTMLDivElement> {
  /** Visible title that names the chart. Without one, name it with `aria-label` or `aria-labelledby`. */
  label?: ReactNode;
  /** The series, in the order of their color slots. */
  series: readonly ScatterChartSeries[];
  /** Names the x axis in each observation's name, its tooltip and the table. Defaults to `x`. */
  xLabel?: string | undefined;
  /** Names the y axis in each observation's name, its tooltip and the table. Defaults to `y`. */
  yLabel?: string | undefined;
  /** Drawing height, in pixels. Defaults to 240; the width follows the container. */
  height?: number | undefined;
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
  /** How values are formatted on the axes, in names, the tooltip and the table. */
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /** Replaces the generated summary of the y values. */
  summary?: string | undefined;
  /** Show the summary under the title. Defaults to `false`. */
  showSummary?: boolean | undefined;
  /** Show the legend. Defaults to `true` when there is more than one series. */
  showLegend?: boolean | undefined;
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
const ScatterPlot = memo(function ScatterPlot(props: ScatterPlotProps) {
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
  height = 240,
  xRange,
  yRange,
  formatOptions,
  formatValue,
  formatAxisValue,
  renderTooltip,
  summary,
  showSummary,
  showLegend: showLegendProp,
  hiddenKeys,
  defaultHiddenKeys,
  onHiddenKeysChange,
  className,
  ref,
  ...rest
}: ScatterChartProps) {
  const strings = useText(contentStrings, dashboardStrings);
  const { width, element, frameRef } = useChartFrame(ref);
  const format = useValueFormat(formatOptions, series, readScatterValues);
  const formatX = useValueFormat(formatOptions, series, readScatterPlaces);
  const [hidden, setHidden] = useHiddenKeys({ hiddenKeys, defaultHiddenKeys, onHiddenKeysChange });
  const showLegend = showLegendProp ?? hasLegendByDefault(series, hidden);
  const xName = xLabel ?? strings.chartXAxis;
  const yName = yLabel ?? strings.chartYAxis;
  // One object while the names stay, so the memoized plot skips the renders that change nothing.
  const axisNames = useMemo(() => ({ x: xName, y: yName }), [xName, yName]);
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
      legend={
        showLegend ? (
          <ChartLegend items={series} hiddenKeys={hidden} onHiddenKeysChange={setHidden} />
        ) : null
      }
    >
      {model.isEmpty ? (
        <p {...chartHooks.slot('empty')}>{strings.noData}</p>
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
