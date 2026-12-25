import type { ReactNode } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps } from '../../core/props.js';
import type { ChartProps, ChartViewProps } from './chart.js';
import type { ChartHiddenKeysProps } from './chart-legend.js';

/** What names, sums up and explains every chart the library draws. */
export interface ChartSummaryProps {
  /** Visible title that names the chart. Without one, name it with `aria-label` or `aria-labelledby`. */
  label?: ReactNode;
  /** Replaces the generated summary of the values. */
  summary?: string | undefined;
  /** Show the summary under the title. Defaults to `false`. */
  showSummary?: boolean | undefined;
  /** Show the legend. Defaults to `true` when there is more than one series. */
  showLegend?: boolean | undefined;
}

/** The drawing height of a series chart without one. */
export const defaultChartHeight = 240;

/** What the charts of one or more series share. */
export interface SeriesChartProps
  extends
    BaseProps,
    AriaLabellingProps,
    ChartViewProps,
    Pick<ChartProps, 'legendPlacement'>,
    ChartHiddenKeysProps,
    ChartSummaryProps {
  /** Drawing height, in pixels. Defaults to 240; the width follows the container. */
  height?: number | undefined;
  /** How values are formatted on the axes, in names, the tooltip and the table. */
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /** Heads the table's first column. Defaults to the provider's `chartCategory` string. */
  categoryLabel?: string | undefined;
}
