'use client';

import { type ReactNode, useCallback, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { mergeClassNames } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { commonStrings, contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { useNumberFormatter } from '../../primitives/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Chart, type ChartProps, type ChartSeries, type ChartViewProps } from './chart.js';
import { type ChartDatum, type ChartFormatProps, toDatum } from './chart-format.js';
import { chartHooks, donutChartHooks } from './chart-hooks.js';
import { type ChartHiddenKeysProps, ChartLegend, useHiddenKeys } from './chart-legend.js';
import { ChartMarks, type ChartMarkShape, ChartPlot, useChartPoints } from './chart-points.js';
import { type DonutGeometry, resolveDonutGeometry } from './donut-geometry.js';
import { type DonutFormats, toDonutTable } from './donut-table.js';
import { useValueFormat } from './use-value-format.js';

/** One part of a donut chart's whole. */
export interface DonutChartSegment extends ChartSeries {
  /** The segment's amount; values that are not finite, positive numbers draw no slice. */
  value: number;
}

export interface DonutChartProps
  extends
    BaseProps,
    AriaLabellingProps,
    ChartViewProps,
    Pick<ChartProps, 'legendPlacement'>,
    ChartHiddenKeysProps,
    Pick<ChartFormatProps<Key>, 'formatValue' | 'renderTooltip'>,
    RefProps<HTMLDivElement> {
  /** Visible title that names the chart. Without one, name it with `aria-label` or `aria-labelledby`. */
  label?: ReactNode;
  /** The segments, clockwise from the top, in the order of their color slots. */
  segments: readonly DonutChartSegment[];
  /** The ring's diameter, in pixels. Defaults to 160. */
  diameter?: number | undefined;
  /** How values and the total are formatted. */
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /** Heads the table's column of segments. Defaults to the provider's `chartCategory` string. */
  categoryLabel?: string | undefined;
  /** Replaces the generated summary of the total and the largest segment. */
  summary?: string | undefined;
  /** Show the summary under the title. Defaults to `false`. */
  showSummary?: boolean | undefined;
  /** Show the legend. Defaults to `true`. */
  showLegend?: boolean | undefined;
}

const readSegmentValues = (segments: DonutChartProps['segments']) =>
  segments.map((segment) => segment.value);
const shareFormat: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 1 };

/** A segment's datum: the segment is its series, and `at` is the segment's id. */
function toSegmentDatum(
  segments: readonly DonutChartSegment[],
  slice: { series: number; value: number },
): ChartDatum<Key> {
  const segment = requireDefined(segments[slice.series]);
  return toDatum(segments, { series: slice.series, at: segment.id, value: slice.value });
}

/** Each slice's element, named by its segment, value and share. */
function toSliceShapes(
  slices: DonutGeometry['slices'],
  options: {
    segments: readonly DonutChartSegment[];
    strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof dashboardStrings]>;
    formats: DonutFormats;
    writeValue: (series: number, value: number) => string;
  },
): ChartMarkShape[] {
  const { segments, strings, formats, writeValue } = options;
  return slices.map((slice) => {
    const segment = requireDefined(segments[slice.series]);
    return {
      key: slice.key,
      element: 'path',
      hooks: (isActive) =>
        donutChartHooks.slot('slice', {
          series: slice.series,
          tone: segment.tone,
          active: isActive,
        }),
      label: strings.donutSegment(
        segment.label,
        writeValue(slice.series, slice.value),
        formats.share.format(slice.share),
      ),
      geometry: { d: slice.path },
    };
  });
}

/** The slices around the total, each slice a focusable value with a tooltip. */
function DonutPlot({
  geometry,
  diameter,
  segments,
  formats,
  writeValue,
  renderTooltip,
}: {
  geometry: DonutGeometry;
  diameter: number;
  segments: readonly DonutChartSegment[];
  formats: DonutFormats;
  writeValue: (series: number, value: number) => string;
  renderTooltip: DonutChartProps['renderTooltip'];
}) {
  const strings = useText(commonStrings, contentStrings, dashboardStrings);
  const { slices, total } = geometry;
  const values = useMemo(
    () => slices.map(({ key, index }) => ({ key, index, series: 0 })),
    [slices],
  );
  const points = useChartPoints(values);
  const shapes = useMemo(
    () => toSliceShapes(slices, { segments, strings, formats, writeValue }),
    [slices, segments, strings, formats, writeValue],
  );
  const active = slices.find((slice) => slice.key === points.activeKey);
  const centre = diameter / 2;
  return (
    <ChartPlot
      width={diameter}
      height={diameter}
      points={points}
      tooltip={{
        label: active ? requireDefined(segments[active.series]).label : '',
        series: active?.series ?? 0,
        tone: active ? requireDefined(segments[active.series]).tone : undefined,
        value: active
          ? strings.donutValue(
              writeValue(active.series, active.value),
              formats.share.format(active.share),
            )
          : '',
        content:
          active && renderTooltip
            ? renderTooltip({
                datum: toSegmentDatum(segments, active),
                value: writeValue(active.series, active.value),
                at: requireDefined(segments[active.series]).label,
              })
            : null,
      }}
    >
      <ChartMarks shapes={shapes} points={points} />
      <text
        {...donutChartHooks.slot('total')}
        x={centre}
        y={centre}
        textAnchor="middle"
        dominantBaseline="middle"
        aria-hidden="true"
      >
        {strings.totalCount(formats.value.format(total))}
      </text>
    </ChartPlot>
  );
}

/** What the chart says of itself: its total and its largest shown segment, or that it has none. */
function summarizeDonut(
  { slices, total }: DonutGeometry,
  { segments, formats }: { segments: readonly DonutChartSegment[]; formats: DonutFormats },
  strings: TextOfModules<[typeof contentStrings, typeof dashboardStrings]>,
): string {
  const largest = slices.reduce<DonutGeometry['slices'][number] | undefined>(
    (best, slice) => (!best || slice.value > best.value ? slice : best),
    undefined,
  );
  if (!largest) return strings.noData;
  return strings.donutSummary(
    formats.value.format(total),
    requireDefined(segments[largest.series]).label,
    formats.share.format(largest.share),
  );
}

/**
 * A donut chart of the parts of a whole, with the total in the middle. Each slice is a named,
 * focusable value with a tooltip; the legend shows and hides segments, and the values can be shown
 * as a table.
 */
export function DonutChart({
  label,
  segments,
  diameter = 160,
  formatOptions,
  formatValue,
  renderTooltip,
  categoryLabel,
  summary,
  showSummary,
  showLegend = true,
  hiddenKeys,
  defaultHiddenKeys,
  onHiddenKeysChange,
  className,
  ...rest
}: DonutChartProps) {
  const strings = useText(commonStrings, contentStrings, dashboardStrings);
  const format = useValueFormat(formatOptions, segments, readSegmentValues);
  const share = useNumberFormatter(shareFormat);
  const formats = useMemo(() => ({ value: format, share }), [format, share]);
  const writeValue = useCallback(
    (series: number, value: number) =>
      formatValue ? formatValue(toSegmentDatum(segments, { series, value })) : format.format(value),
    [formatValue, segments, format],
  );
  // Built only when the table view shows, and again only for new data or writing.
  const heading = categoryLabel ?? strings.chartCategory;
  const table = useCallback(
    () =>
      toDonutTable(segments, {
        formats,
        writeValue,
        headings: [heading, strings.chartAmount, strings.chartShare],
      }),
    [segments, formats, writeValue, heading, strings],
  );
  const [hidden, setHidden] = useHiddenKeys({ hiddenKeys, defaultHiddenKeys, onHiddenKeysChange });
  const geometry = useMemo(
    () =>
      resolveDonutGeometry({
        values: segments
          .map(({ value, id }, series) => ({ series, value, id }))
          .filter(({ id }) => !hidden.has(id)),
        diameter,
      }),
    [segments, hidden, diameter],
  );
  const isEmpty = geometry.slices.length === 0;
  return (
    <Chart
      {...rest}
      isEmpty={isEmpty}
      className={mergeClassNames(donutChartHooks.className, className)}
      label={label}
      summary={summary ?? summarizeDonut(geometry, { segments, formats }, strings)}
      showSummary={showSummary}
      table={table}
      legend={
        showLegend ? (
          <ChartLegend items={segments} hiddenKeys={hidden} onHiddenKeysChange={setHidden} />
        ) : null
      }
    >
      {isEmpty ? (
        <p {...chartHooks.slot('empty')}>{strings.noData}</p>
      ) : (
        <DonutPlot
          geometry={geometry}
          diameter={diameter}
          segments={segments}
          formats={formats}
          writeValue={writeValue}
          renderTooltip={renderTooltip}
        />
      )}
    </Chart>
  );
}
