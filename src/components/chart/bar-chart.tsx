'use client';

import { memo, type ReactNode, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, Orientation, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { getNumberFormat } from '../../utils/intl-format.js';
import { requireDefined } from '../../utils/require-defined.js';
import { splitBarScaleOptions, useBarChartModel } from './bar-chart-model.js';
import type { BarChartLayout, BarGeometry } from './bar-geometry.js';
import { ChartFrame, type ChartProps, type ChartSeries, type ChartViewProps } from './chart.js';
import { ChartAxis } from './chart-axis.js';
import { type ChartDatum, type ChartFormatProps, toDatum, toTooltipText } from './chart-format.js';
import { barChartHooks, chartHooks } from './chart-hooks.js';
import {
  type ChartHiddenKeysProps,
  ChartLegend,
  hasLegendByDefault,
  useHiddenKeys,
} from './chart-legend.js';
import { ChartMarks, type ChartMarkShape, ChartPlot, useChartPoints } from './chart-points.js';
import { type ChartReference, ChartReferences, type PlacedReference } from './chart-references.js';
import { useChartFrame } from './use-chart-box.js';

export type { BarChartLayout } from './bar-geometry.js';

/** A series of a bar chart: one value per category, in the order of the categories. */
export interface BarChartSeries extends ChartSeries {
  /** Values that are not finite numbers draw no bar. */
  values: readonly number[];
}

export interface BarChartProps
  extends
    BaseProps,
    AriaLabellingProps,
    ChartViewProps,
    Pick<ChartProps, 'legendPlacement'>,
    ChartHiddenKeysProps,
    ChartFormatProps<string>,
    RefProps<HTMLDivElement> {
  /** Visible title that names the chart. Without one, name it with `aria-label` or `aria-labelledby`. */
  label?: ReactNode;
  /** The categories along the category axis, each named once. */
  categories: readonly string[];
  /** The series, in the order of their color slots. */
  series: readonly BarChartSeries[];
  /** `grouped` bars side by side or `stacked` into one bar per category. Defaults to `grouped`. */
  layout?: BarChartLayout | undefined;
  /** `vertical` bars rise from the bottom; `horizontal` bars grow from the left. Defaults to `vertical`. */
  orientation?: Orientation | undefined;
  /** Drawing height, in pixels. Defaults to 240; the width follows the container. */
  height?: number | undefined;
  /**
   * The value at the low end of the value axis, so charts side by side can share a scale. Defaults
   * to a nice value at or below zero and the lowest bar end. A bar past a fixed end is cut there.
   */
  minValue?: number | undefined;
  /** The value at the high end of the value axis (100 for a share that always runs to 100). */
  maxValue?: number | undefined;
  /** How values are formatted on the axis, in names, the tooltip and the table. */
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /**
   * Lines and bands at values of the value axis, across the bars whichever way they run; they do
   * not stretch the axis, and the plot cuts them.
   */
  references?: readonly ChartReference[] | undefined;
  /** Heads the table's column of categories. Defaults to the provider's `chartCategory` string. */
  categoryLabel?: string | undefined;
  /** Replaces the generated summary of the values. */
  summary?: string | undefined;
  /** Show the summary under the title. Defaults to `false`. */
  showSummary?: boolean | undefined;
  /** Show the legend. Defaults to `true` when there is more than one series. */
  showLegend?: boolean | undefined;
}

interface BarPlotProps {
  geometry: BarGeometry;
  width: number;
  height: number;
  categories: readonly string[];
  series: readonly BarChartSeries[];
  orientation: Orientation;
  /** Writes each value, given its datum. */
  writeValue: (datum: ChartDatum) => string;
  renderTooltip: ChartFormatProps<string>['renderTooltip'];
  references: readonly PlacedReference[];
}

/**
 * The axes and the bars, each bar a focusable value with a tooltip. It skips a render while its
 * inputs are unchanged, as when the chart around it renders for its summary.
 */
const BarPlot = memo(function BarPlot(props: BarPlotProps) {
  const { geometry, width, height, categories, series, orientation, references } = props;
  const strings = useText(contentStrings, dashboardStrings);
  const { writeValue } = props;
  const isVertical = orientation === 'vertical';
  const points = useChartPoints(geometry.bars, !isVertical);
  const { plot, bars, values, bands } = geometry;
  const active = bars.find((bar) => bar.key === points.activeKey);
  // Each bar's name is written once per geometry, so a hover renders only the bars it changes.
  const shapes = useMemo(
    () =>
      bars.map((bar): ChartMarkShape => {
        const entry = requireDefined(series[bar.series]);
        const at = requireDefined(categories[bar.index]);
        return {
          key: bar.key,
          element: 'rect',
          hooks: (isActive) =>
            barChartHooks.slot('bar', { series: bar.series, tone: entry.tone, active: isActive }),
          label: strings.chartValue(entry.label, at, writeValue(toDatum(series, { ...bar, at }))),
          geometry: { x: bar.x, y: bar.y, width: bar.width, height: bar.height },
        };
      }),
    [bars, series, categories, strings, writeValue],
  );
  const valueAxis = isVertical
    ? { position: 'left' as const, offset: plot.left, range: [plot.bottom, plot.top] as const }
    : { position: 'bottom' as const, offset: plot.bottom, range: [plot.left, plot.right] as const };
  const categoryAxis = isVertical
    ? { position: 'bottom' as const, offset: plot.bottom, range: [plot.left, plot.right] as const }
    : { position: 'left' as const, offset: plot.left, range: [plot.top, plot.bottom] as const };
  return (
    <ChartPlot
      width={width}
      height={height}
      points={points}
      tooltip={toTooltipText({
        active: active ? { ...active, at: requireDefined(categories[active.index]) } : undefined,
        series,
        writeAt: (at) => at,
        writeValue: props.writeValue,
        renderTooltip: props.renderTooltip,
      })}
    >
      <ChartAxis
        {...valueAxis}
        ticks={values.ticks()}
        gridLength={isVertical ? plot.right - plot.left : plot.bottom - plot.top}
      />
      <ChartAxis {...categoryAxis} ticks={bands.ticks()} />
      <ChartReferences placed={references} />
      <ChartMarks shapes={shapes} points={points} />
    </ChartPlot>
  );
});

/**
 * A bar chart of one or more series over categories, grouped or stacked, vertical or horizontal,
 * on a value axis that starts at zero. Each bar is a named, focusable value with a tooltip; the
 * legend shows and hides series, and the values can be shown as a table.
 */
export function BarChart(props: BarChartProps) {
  const [scale, chartProps] = splitBarScaleOptions(props);
  const {
    label,
    categories,
    series,
    layout = 'grouped',
    orientation = 'vertical',
    references,
    height = 240,
    formatValue,
    renderTooltip,
    categoryLabel,
    summary,
    showSummary,
    showLegend: showLegendProp,
    hiddenKeys,
    defaultHiddenKeys,
    onHiddenKeysChange,
    className,
    ref,
    ...rest
  } = chartProps;
  const strings = useText(contentStrings, dashboardStrings);
  const { width, element, frameRef } = useChartFrame(ref);
  const format = getNumberFormat(useLocale().locale, scale.formatOptions);
  const [hidden, setHidden] = useHiddenKeys({ hiddenKeys, defaultHiddenKeys, onHiddenKeysChange });
  const showLegend = showLegendProp ?? hasLegendByDefault(series, hidden);
  const model = useBarChartModel({
    element,
    series,
    hidden,
    format,
    layout: { categories, layout, orientation, width, height, ...scale },
    references,
    formatValue,
    categoryLabel: categoryLabel ?? strings.chartCategory,
  });
  const { geometry, marks } = model;
  const isEmpty = geometry.bars.length === 0;
  return (
    <ChartFrame
      followsWidth
      {...rest}
      ref={frameRef}
      data-layout={layout}
      data-orientation={orientation}
      isEmpty={isEmpty}
      className={mergeClassNames(barChartHooks.className, className)}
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
      {isEmpty ? (
        <p {...chartHooks.slot('empty')}>{strings.noData}</p>
      ) : (
        <BarPlot
          geometry={geometry}
          width={width}
          height={height}
          categories={categories}
          series={series}
          orientation={orientation}
          writeValue={model.writeValue}
          renderTooltip={renderTooltip}
          references={marks.placed}
        />
      )}
    </ChartFrame>
  );
}
