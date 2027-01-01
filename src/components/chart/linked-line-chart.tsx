'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useIdFactory } from '../../utils/use-id-factory.js';
import { useLatest } from '../../utils/use-latest.js';
import { ChartEmpty, ChartFrame, type ChartProps } from './chart.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartPlacement } from './chart-placement.js';
import type { ChartReferenceLine } from './chart-references.js';
import { useChartViewport } from './chart-viewport.js';
import type { LinkedChartGetPlotActions } from './linked-actions.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { useChannelVisibility } from './linked-legend.js';
import {
  type LinkedChartHighlight,
  type LinkedChartMeasurements,
  measurementRows,
} from './linked-measurements.js';
import {
  axisTitle,
  drawChannel,
  getCaptureDomain,
  type LinkedChartLayout,
  orderChannels,
  prepareChannels,
  readCursors,
} from './linked-model.js';
import { LinkedPlots } from './linked-plots.js';
import { LinkedReadings } from './linked-readings.js';
import { chartSummary, toCaptureTable } from './linked-summary.js';
import { findSelectedMark, type LinkedChartMark } from './mark-selection.js';
import type { ChartViewportProps } from './numeric-axis.js';
import { applyRadixes, useBusRadixes } from './use-bus-radix.js';
import { useChartFrame, useLabelMargin } from './use-chart-box.js';
import { type ChartCursorProps, cursorKey, useChartCursors } from './use-chart-cursors.js';
import { type ChartDifferentialProps, useChartDifferentials } from './use-chart-differentials.js';
import { useReadingSelection } from './use-reading-selection.js';
import { type LinkedChartYZoomProps, useHeldMargin, useYRanges } from './use-y-zoom.js';

export interface LinkedLineChartProps
  extends
    Omit<ChartProps, 'children' | 'summary' | 'table' | 'legend' | 'isEmpty'>,
    ChartViewportProps,
    ChartCursorProps,
    ChartDifferentialProps,
    LinkedChartYZoomProps {
  /** Accepted entry suffixes and their multipliers in source x units. */
  xUnits?: Readonly<Record<string, number>> | undefined;
  /** Additional readout rows, supplied directly or calculated from the current capture and cursors. */
  measurements?: LinkedChartMeasurements | undefined;
  channels: readonly LinkedChartChannel[];
  /** `stacked` gives each channel its own plot; `overlay` draws them all in one. */
  layout?: LinkedChartLayout | undefined;
  /** Height in pixels of each plot including its axes: 160 stacked, 320 in an overlay. */
  channelHeight?: number | undefined;
  /** Named stationary x references common to every channel. */
  xReferences?: readonly ChartReferenceLine[] | undefined;
  /** Movable named x markers, controlled or initially supplied. */
  markers?: readonly ChartReferenceLine[] | undefined;
  defaultMarkers?: readonly ChartReferenceLine[] | undefined;
  onMarkersChange?: ((markers: readonly ChartReferenceLine[]) => void) | undefined;
  /** `hidden` leaves the readings to the host, which builds its own from the same props. */
  readings?: 'table' | 'hidden' | undefined;
  /** Source geometry the host emphasizes, such as what a row of its own table measures. */
  highlights?: readonly LinkedChartHighlight[] | undefined;
  /** Reports the cursor, marker, differential endpoint or channel point the reader selects. */
  onMarkSelect?: ((mark: LinkedChartMark) => void) | undefined;
  /** Host commands appended to each plot's context menu. */
  getPlotActions?: LinkedChartGetPlotActions | undefined;
  summary?: string | undefined;
}

const defaultHeights = { stacked: 160, overlay: 320 } as const;

const noMarkers: readonly ChartReferenceLine[] = [];

function usePlacement(
  props: LinkedLineChartProps,
  model: { extent: ScaleInterval; lanes: ReturnType<typeof drawChannel>[] },
) {
  const strings = useText(commonStrings, contentStrings, dashboardStrings);
  const makeId = useIdFactory();
  const [markers, setMarkers] = useControllableState(
    props.markers,
    props.defaultMarkers ?? noMarkers,
    props.onMarkersChange,
  );
  const selection = useReadingSelection(props.readings !== 'hidden');
  const cursorState = useChartCursors(props, model, (id) => selection.select(cursorKey(id)));
  const addMarker = (x: number) => {
    const id = makeId(markers.map((m) => String(m.id)))();
    let index = markers.length + 1;
    const labels = new Set(markers.map((m) => m.label));
    while (labels.has(strings.chartMarker(String(index)))) index++;
    setMarkers([...markers, { id, label: strings.chartMarker(String(index)), value: x }]);
  };
  const differentials = useChartDifferentials(
    props,
    {
      lanes: model.lanes,
      cursors: cursorState.cursors,
      markers,
      references: props.xReferences ?? noMarkers,
    },
    selection.select,
  );
  const reportMark = useLatest((key: string) => {
    const mark = findSelectedMark(key, {
      cursors: cursorState.cursors,
      markers,
      differentials: differentials.readings.map((reading) => reading.differential),
      channels: props.channels,
    });
    if (mark) props.onMarkSelect?.(mark);
  });
  // The host hears a newly selected mark after the chart commits it.
  const selected = selection.current;
  useEffect(() => {
    if (selected !== undefined) reportMark.current(selected);
  }, [selected, reportMark]);
  const placement: ChartPlacement = {
    differentials,
    markers,
    ...cursorState,
    selection,
    addMarker,
    setMarker: (key, x) => setMarkers(markers.map((m) => (m.id === key ? { ...m, value: x } : m))),
    removeMarker: (key) => setMarkers(markers.filter((m) => m.id !== key)),
  };
  return placement;
}

function useLinkedModel(props: LinkedLineChartProps) {
  const { channels, xScale = 'linear', layout = 'stacked', channelHeight } = props;
  const height =
    channelHeight !== undefined && Number.isFinite(channelHeight)
      ? Math.max(64, channelHeight)
      : defaultHeights[layout];
  const { frameRef, width: frameWidth, element } = useChartFrame(props.ref);
  // An overlay's plot fills the space its legend leaves beside it.
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const surfaceSize = useElementSize(layout === 'overlay' ? surface : null);
  const width = surfaceSize && surfaceSize.width > 0 ? Math.floor(surfaceSize.width) : frameWidth;
  const { locale } = useLocale();
  const { ranges, actions: yAxes } = useYRanges(props);
  // Ordering and extents depend on the data alone; a y zoom step only builds the axes again.
  const ordered = useMemo(() => orderChannels(channels), [channels]);
  const prepared = useMemo(
    () => prepareChannels(ordered, { height, layout, locale, ranges }),
    [ordered, height, layout, locale, ranges],
  );
  const { extent, hasData } = useMemo(() => getCaptureDomain(channels, xScale), [channels, xScale]);
  const radixes = useBusRadixes();
  // An overlay's axis titles stand above its axes, so they take the axes' room too.
  const labels = useMemo(
    () =>
      prepared.axes.flatMap((axis) => [
        ...axis.y.ticks().map((t) => t.label),
        ...(layout === 'overlay' ? [axisTitle(axis)] : []),
      ]),
    [prepared, layout],
  );
  const margin = useHeldMargin(Math.max(24, useLabelMargin(element, labels)), ranges.size > 0);
  const left = Math.min(width / 2, margin * (layout === 'overlay' ? prepared.axes.length : 1));
  const view = useChartViewport(props, extent, [left, Math.max(left + 1, width - 32)]);
  const { axis } = view;
  // A state channel's last state holds to the newest sample of every channel.
  const hold = extent[1];
  const drawn = useMemo(
    () => prepared.channels.map((c) => drawChannel(c, axis, hold)),
    [prepared, axis, hold],
  );
  const lanes = useMemo(() => applyRadixes(drawn, radixes.chosen), [drawn, radixes.chosen]);
  const { axes } = prepared;
  return {
    frameRef,
    setSurface,
    width,
    extent,
    lanes,
    axes,
    yAxes,
    radixes,
    view,
    height,
    hasData,
  };
}

function CaptureView({
  props,
  model,
  placement,
  visibility,
}: {
  props: LinkedLineChartProps;
  model: ReturnType<typeof useLinkedModel>;
  placement: ChartPlacement;
  visibility: ReturnType<typeof useChannelVisibility>;
}) {
  const { view, lanes, extent } = model;
  const strings = useText(commonStrings, contentStrings, dashboardStrings);
  const { xLabel = strings.chartXAxis, xReferences = noMarkers } = props;
  const readout = readCursors(lanes, placement.pair);
  const extra = measurementRows(props.measurements, lanes, {
    differentials: placement.differentials.readings,
    pair: placement.hasPair ? readout : null,
    cursors: placement.cursors,
    markers: placement.markers,
    xReferences,
    visibleRange: view.axis.domain,
  });
  const highlights = [
    ...(props.highlights ?? []),
    ...(extra.find((row) => row.id === placement.selection.current)?.highlights ?? []),
  ];
  return (
    <>
      <LinkedPlots
        props={props}
        model={model}
        placement={placement}
        visibility={visibility}
        highlights={highlights}
      />
      {props.readings === 'hidden' ? null : (
        <LinkedReadings
          lanes={lanes}
          placement={placement}
          references={xReferences}
          formatX={view.writeX}
          xLabel={xLabel}
          extent={extent}
          xUnits={props.xUnits}
          extra={extra}
          readout={readout}
        />
      )}
    </>
  );
}

export type LinkedModel = ReturnType<typeof useLinkedModel>;

export function LinkedLineChart(props: LinkedLineChartProps) {
  const {
    channels,
    layout,
    getPlotActions,
    readings,
    highlights,
    onMarkSelect,
    channelHeight,
    legendPlacement,
    xReferences,
    xUnits,
    measurements,
    visibleRange,
    defaultVisibleRange,
    onVisibleRangeChange,
    cursors,
    defaultCursors,
    differentials,
    defaultDifferentials,
    onDifferentialsChange,
    onCursorsChange,
    markers,
    defaultMarkers,
    onMarkersChange,
    xScale,
    formatX,
    xLabel,
    summary,
    allowsYZoom,
    allowsYPan,
    yRanges,
    defaultYRanges,
    onYRangesChange,
    ...frame
  } = props;
  const strings = useText(commonStrings, contentStrings, dashboardStrings);
  const model = useLinkedModel(props);
  const { frameRef, hasData } = model;
  const placement = usePlacement(props, model);
  const visibility = useChannelVisibility();
  const axisLabel = xLabel ?? strings.chartXAxis;
  const table = useCallback(
    () => toCaptureTable(channels, axisLabel, strings),
    [channels, axisLabel, strings],
  );
  return (
    <ChartFrame
      followsWidth
      {...frame}
      {...hooks.root({
        className: props.className,
        data: { 'x-scale': xScale ?? 'linear', layout: layout === 'overlay' ? layout : undefined },
      })}
      ref={frameRef}
      isEmpty={!hasData}
      table={table}
      summary={chartSummary({ ...props, formatX: model.view.writeX }, strings)}
    >
      {hasData ? (
        <CaptureView props={props} model={model} placement={placement} visibility={visibility} />
      ) : (
        <ChartEmpty />
      )}
    </ChartFrame>
  );
}
