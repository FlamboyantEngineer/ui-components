'use client';

import { useMemo, useState } from 'react';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { useChartViewport } from './chart-viewport.js';
import {
  axisTitle,
  channelTitle,
  type LinkedChartLayout,
  plotHeight,
  prepareChannels,
  type PreparedChannels,
} from './linked-model.js';
import type { ChartViewportProps } from './numeric-axis.js';
import type { OrderedChannel } from './ordered-channel.js';
import { fitRows, readRowHeight, rowTicks } from './rows-model.js';
import { useLabelMargin } from './use-chart-box.js';
import { useHeldMargin } from './use-y-zoom.js';

const defaultHeights = { stacked: 160, overlay: 320, rows: 32 } as const;

interface LayoutProps extends ChartViewportProps {
  layout?: LinkedChartLayout | undefined;
  channelHeight?: number | undefined;
  rowHeight?: number | undefined;
}

interface LayoutInput {
  ordered: readonly OrderedChannel[];
  element: Element | null;
  width: number;
  locale: string;
  /** The host's or reader's y ranges by axis key. */
  ranges: ReadonlyMap<string, ScaleInterval>;
  extent: ScaleInterval;
}

/** Each plot's height with its axes, or in rows each row's height. */
function readHeight({ layout = 'stacked', channelHeight, rowHeight }: LayoutProps): number {
  if (layout === 'rows') return readRowHeight(rowHeight);
  if (channelHeight !== undefined && Number.isFinite(channelHeight))
    return Math.max(64, channelHeight);
  return defaultHeights[layout];
}

/**
 * The rows' gutter: the widest name, then the widest miniature axis label, measured in the
 * chart's font.
 */
function useRowGutter(
  element: Element | null,
  prepared: PreparedChannels | undefined,
  locale: string,
): number {
  const names = useMemo(
    () => prepared?.channels.map((entry) => channelTitle(entry.channel)) ?? [],
    [prepared],
  );
  const ticks = useMemo(
    () =>
      prepared?.axes.flatMap((axis) =>
        axis.states
          ? []
          : rowTicks(axis.y, { format: axis.members[0]?.formatY, locale }).map((t) => t.label),
      ) ?? [],
    [prepared, locale],
  );
  return useLabelMargin(element, names) + useLabelMargin(element, ticks);
}

/**
 * A linked chart's axes and x view. Stacked and overlaid plots leave room for their axes' labels
 * before the view is made. Rows fit their amplitude channels to the view, so their axes are built
 * after it, and their gutter only grows, so zooming or streaming never shakes the plot.
 */
export function useLinkedLayout(props: LayoutProps, input: LayoutInput) {
  const { layout = 'stacked' } = props;
  const { ordered, element, width, locale, ranges, extent } = input;
  const isRows = layout === 'rows';
  const height = readHeight(props);
  const base = useMemo(
    () => prepareChannels(ordered, { height, layout, locale, ranges }),
    [ordered, height, layout, locale, ranges],
  );
  // An overlay's axis titles stand above its axes, so they take the axes' room too.
  const labels = useMemo(
    () =>
      isRows
        ? []
        : base.axes.flatMap((axis) => [
            ...axis.y.ticks().map((t) => t.label),
            ...(layout === 'overlay' ? [axisTitle(axis)] : []),
          ]),
    [base, layout, isRows],
  );
  const margin = useHeldMargin(Math.max(24, useLabelMargin(element, labels)), ranges.size > 0);
  const [rowGutter, setRowGutter] = useState(0);
  const left = isRows
    ? Math.min(width / 2, rowGutter)
    : Math.min(width / 2, margin * (layout === 'overlay' ? base.axes.length : 1));
  const view = useChartViewport(props, extent, [left, Math.max(left + 1, width - 32)]);
  const visible = view.axis.domain;
  const prepared = useMemo(
    () =>
      isRows
        ? prepareChannels(ordered, {
            height,
            layout,
            locale,
            ranges,
            homes: fitRows(ordered, visible),
          })
        : base,
    [isRows, base, ordered, height, layout, locale, ranges, visible],
  );
  const gutter = Math.ceil(useRowGutter(element, isRows ? prepared : undefined, locale));
  // Adjusting state while rendering keeps the rows from drawing once at the narrower gutter.
  if (isRows && gutter > rowGutter) setRowGutter(gutter);
  return { prepared, view, height: plotHeight(layout, height, ordered.length) };
}
