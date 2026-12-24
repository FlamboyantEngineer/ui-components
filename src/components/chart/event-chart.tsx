'use client';

import { type ReactNode, useCallback, useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import {
  commonStrings,
  contentStrings,
  dashboardStrings,
  timelineStrings,
} from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { ChartEmpty, ChartFrame, type ChartProps } from './chart.js';
import { ChartAxis } from './chart-axis.js';
import { eventChartHooks as hooks } from './chart-hooks.js';
import { ChartMarks, type ChartMarkShape, ChartPlot, useChartPoints } from './chart-points.js';
import { type NumericViewport, useChartViewport, ViewportSurface } from './chart-viewport.js';
import { type ChartViewportProps, findAxisExtent, isAxisValue } from './numeric-axis.js';
import { useChartFrame } from './use-chart-box.js';

export interface EventChartItem {
  /** Stable identity, including when several events have identical coordinates. */
  id: Key;
  label: string;
  start: number;
  /** An interval ends here, inclusively. Omit for a point. */
  end?: number | undefined;
}

export interface EventChartProps
  extends
    Omit<ChartProps, 'table' | 'children' | 'summary' | 'legend' | 'legendPlacement' | 'isEmpty'>,
    ChartViewportProps {
  events: readonly EventChartItem[];
  /** Replaces the generated accessible summary. */
  summary?: string | undefined;
  /**
   * Replaces the tooltip's content for the hovered or focused event, as `renderTooltip` does on the
   * other charts. Its accessible name still includes the exact coordinates.
   */
  renderTooltip?: ((context: EventChartTooltipContext) => ReactNode) | undefined;
}

/** What an event chart's custom tooltip is given. */
export interface EventChartTooltipContext {
  /** The original event. */
  event: EventChartItem;
  /** Its start as the chart writes it (with `formatX`, and the exact value when they differ). */
  start: string;
  /** Its end as the chart writes it, or `undefined` for a point. */
  end: string | undefined;
}

function formatEventValue(value: number, format: ((value: number) => string) | undefined) {
  const raw = String(value);
  const label = format?.(value) ?? raw;
  return label === raw ? raw : label + ' (' + raw + ')';
}

interface EventPlotProps {
  events: readonly EventChartItem[];
  view: NumericViewport;
  width: number;
  label: string;
  formatX: EventChartProps['formatX'];
  renderTooltip: EventChartProps['renderTooltip'];
}

const eventTrack = { height: 80, axisY: 46, centerY: 25, radius: 5 };

/** An event's start and end as the chart writes them. */
function writeEvent(event: EventChartItem, formatX: EventPlotProps['formatX']) {
  return {
    event,
    start: formatEventValue(event.start, formatX),
    end: event.end === undefined ? undefined : formatEventValue(event.end, formatX),
  };
}

function describeEvent(
  event: EventChartItem,
  formatX: EventPlotProps['formatX'],
  strings: TextOfModules<
    [typeof commonStrings, typeof contentStrings, typeof dashboardStrings, typeof timelineStrings]
  >,
) {
  const { start, end } = writeEvent(event, formatX);
  return end === undefined ? start : strings.valueRange(start, end);
}

function EventPlot({ events, view, width, label, formatX, renderTooltip }: EventPlotProps) {
  const strings = useText(commonStrings, contentStrings, dashboardStrings, timelineStrings);
  const { axis } = view;
  const [left, right] = axis.range;
  const points = useMemo(
    () =>
      events
        .filter((e) => e.start <= axis.domain[1] && (e.end ?? e.start) >= axis.domain[0])
        .map((event, index) => ({
          event,
          key: toKeyIdentity(event.id),
          index,
          series: 0,
          position: event.start,
        })),
    [events, axis],
  );
  const focus = useChartPoints(points);
  const active = points.find((p) => p.key === focus.activeKey)?.event;
  const detail = (e: EventChartItem) => describeEvent(e, formatX, strings);
  const shapes = useMemo(
    () =>
      points.map(({ event, key }): ChartMarkShape => {
        const pos = Math.max(left, axis.map(event.start));
        const isInstant = event.end === undefined || event.end === event.start;
        const end = event.end ?? event.start;
        return {
          key,
          element: isInstant ? 'circle' : 'rect',
          hooks: (isActive) => hooks.slot('event', { active: isActive }),
          label: strings.itemList([event.label, describeEvent(event, formatX, strings)], 'unit'),
          geometry: isInstant
            ? { cx: pos, cy: eventTrack.centerY, r: eventTrack.radius }
            : {
                x: pos,
                y: eventTrack.centerY - eventTrack.radius,
                height: 2 * eventTrack.radius,
                width: Math.max(1, Math.min(right, axis.map(end)) - pos),
              },
        };
      }),
    [points, axis, left, right, formatX, strings],
  );
  return (
    <ViewportSurface view={view} label={label}>
      <ChartPlot
        width={width}
        height={eventTrack.height}
        points={focus}
        tooltip={{
          label: active?.label ?? '',
          value: active ? detail(active) : '',
          series: 0,
          tone: undefined,
          content: active ? renderTooltip?.(writeEvent(active, formatX)) : undefined,
        }}
      >
        <ChartAxis
          position="bottom"
          ticks={axis.ticks()}
          offset={eventTrack.axisY}
          range={axis.range}
        />
        <ChartMarks shapes={shapes} points={focus} />
      </ChartPlot>
    </ViewportSurface>
  );
}

function orderEvents(events: readonly EventChartItem[]) {
  return events
    .filter(
      (e) =>
        Number.isFinite(e.start) &&
        (e.end === undefined || (Number.isFinite(e.end) && e.end >= e.start)),
    )
    .sort((a, b) => a.start - b.start);
}

export function EventChart({
  events,
  renderTooltip,
  xScale = 'linear',
  visibleRange,
  defaultVisibleRange,
  onVisibleRangeChange,
  formatX,
  xLabel,
  summary,
  ref,
  className,
  ...rest
}: EventChartProps) {
  const strings = useText(commonStrings, contentStrings, dashboardStrings, timelineStrings);
  const { width, frameRef } = useChartFrame(ref);
  const valid = useMemo(() => orderEvents(events), [events]);
  const drawable = useMemo(
    () => valid.filter((e) => isAxisValue(e.start, xScale)),
    [valid, xScale],
  );
  const extent = useMemo(
    () =>
      findAxisExtent(
        drawable.flatMap((e) => [e.start, e.end ?? e.start]),
        xScale,
      ),
    [drawable, xScale],
  );
  const label = xLabel ?? strings.chartXAxis;
  const view = useChartViewport(
    { xScale, visibleRange, defaultVisibleRange, onVisibleRangeChange, formatX },
    extent,
    [24, Math.max(25, width - 36)],
  );
  const table = useCallback(
    () => ({
      columns: [strings.chartPoint, strings.timelineStartColumn, strings.timelineEndColumn],
      rows: valid.map((e) => [
        e.label,
        formatEventValue(e.start, formatX),
        e.end === undefined ? '' : formatEventValue(e.end, formatX),
      ]),
    }),
    [strings, valid, formatX],
  );
  return (
    <ChartFrame
      followsWidth
      {...rest}
      {...hooks.root({ className, data: { 'x-scale': xScale } })}
      ref={frameRef}
      isEmpty={!drawable.length}
      table={table}
      summary={summary ?? strings.timelineItemCount(valid.length)}
    >
      {drawable.length ? (
        <>
          <EventPlot
            events={drawable}
            view={view}
            width={width}
            label={label}
            formatX={formatX}
            renderTooltip={renderTooltip}
          />
          <span>{label}</span>
        </>
      ) : (
        <ChartEmpty />
      )}
    </ChartFrame>
  );
}
