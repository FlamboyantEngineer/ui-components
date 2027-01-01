'use client';

// What a line chart draws and says: its geometry, references, table axis and summary.

import { useCallback, useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { toDatumFormatter } from './chart-format.js';
import { toReferenceGroup, toValueReferenceAxis, useChartReferences } from './chart-references.js';
import { useValueSummary } from './chart-summary.js';
import type { LineChartProps, LineChartSeries } from './line-chart.js';
import { createLineValueScale, resolveLineGeometry } from './line-geometry.js';
import { toLineTable } from './line-table.js';
import { createLineXAxis, createLineXReader, type LineXReader } from './line-x-axis.js';
import { readTickLabels, useMeasuredGeometry } from './use-chart-box.js';
import type { ValueFormat } from './value-format.js';

const lineSteps = {
  margin: { top: 8, right: 24, bottom: 24 },
  createValues: createLineValueScale,
  readLabels: readTickLabels,
  resolve: resolveLineGeometry,
};

/**
 * The table's x axis. The table lists every series, hidden ones included, so it reads coordinates
 * from all of them, apart from the drawn axis, which an all-hidden chart leaves empty.
 */
function createTableAxis(
  series: readonly LineChartSeries[],
  { readX, timeZone, locale }: { readX: LineXReader; timeZone: string; locale: string },
) {
  return createLineXAxis({
    read: readX,
    values: series.flatMap((entry) => entry.points.map((point) => point.x)),
    range: [0, 1],
    tickCount: 0,
    timeZone,
    locale,
  });
}

interface LineChartModelInput {
  element: Element | null;
  series: readonly LineChartSeries[];
  hidden: ReadonlySet<Key>;
  box: { width: number; height: number };
  timeZone: string;
  format: ValueFormat;
  options: LineChartOptions;
  categoryLabel: string;
}

/** The props that shape what a line chart draws and writes, apart from its frame. */
type LineChartOptions = Pick<LineChartProps, OptionKey>;

type OptionKey =
  | 'minValue'
  | 'maxValue'
  | 'formatOptions'
  | 'connectsMissing'
  | 'downsample'
  | 'references'
  | 'xReferences'
  | 'formatValue'
  | 'formatAxisValue'
  | 'renderTooltip'
  | 'onValueAction';

/** A line chart's props split into its drawing options and the rest. */
export function splitLineChartOptions(
  props: LineChartProps,
): [LineChartOptions, Omit<LineChartProps, OptionKey>] {
  const {
    minValue,
    maxValue,
    formatOptions,
    connectsMissing,
    downsample,
    references,
    xReferences,
    formatValue,
    formatAxisValue,
    renderTooltip,
    onValueAction,
    ...rest
  } = props;
  return [
    {
      minValue,
      maxValue,
      formatOptions,
      connectsMissing,
      downsample,
      references,
      xReferences,
      formatValue,
      formatAxisValue,
      renderTooltip,
      onValueAction,
    },
    rest,
  ];
}

/** Every value of a line chart's series, for their number format. */
export const readLineValues = (series: readonly LineChartSeries[]) =>
  series.flatMap(({ points }) => points.map((point) => point.y));

/** The shown series laid out, their values, the references placed and described, and the summary. */
export function useLineChartModel(input: LineChartModelInput) {
  const { element, series, hidden, box, timeZone, format, options, categoryLabel } = input;
  const writeValue = useMemo(
    () => toDatumFormatter(options.formatValue, format),
    [options.formatValue, format],
  );
  const { locale } = useLocale();
  // Every x of every series is read once per series and time zone, never per box size or legend toggle.
  const readX = useMemo(() => createLineXReader(series, timeZone), [series, timeZone]);
  const drawn = useMemo(
    () =>
      series
        .map((entry, index) => ({ series: index, points: entry.points, id: entry.id }))
        .filter((entry) => !hidden.has(entry.id)),
    [series, hidden],
  );
  const { minValue, maxValue, formatOptions, formatAxisValue } = options;
  const { connectsMissing, downsample } = options;
  const geometry = useMeasuredGeometry(
    element,
    {
      series: drawn,
      ...box,
      timeZone,
      readX,
      minValue,
      maxValue,
      formatOptions,
      formatAxisValue,
      connectsMissing,
      downsample,
    },
    lineSteps,
  );
  const values = useMemo(() => geometry.lines.flatMap((line) => line.values), [geometry]);
  const { references, xReferences } = options;
  const groups = useMemo(
    () => [
      toReferenceGroup(references, toValueReferenceAxis(geometry.values, format, 'y')),
      toReferenceGroup(xReferences, { ...geometry.xAxis, direction: 'x' }),
    ],
    [references, xReferences, geometry, format],
  );
  const marks = useChartReferences(groups, geometry.plot);
  const generated = useValueSummary({
    values,
    series: drawn.length,
    format,
    references: marks.described,
  });
  // Built only when the table view shows, and again only for new data or writing.
  const table = useCallback(
    () =>
      toLineTable(series, {
        xAxis: createTableAxis(series, { readX, timeZone, locale }),
        writeValue,
        categoryLabel,
      }),
    [series, readX, timeZone, locale, writeValue, categoryLabel],
  );
  return { geometry, values, table, marks, generated, writeValue };
}
