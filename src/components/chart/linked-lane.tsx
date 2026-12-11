'use client';

import { useId } from 'react';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  dashboardStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { isElement } from '../../utils/is-element.js';
import { ChartAxis, type ChartAxisProps } from './chart-axis.js';
import { chartHooks, linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartBox } from './chart-layout.js';
import type { ChartHiddenKeysProps } from './chart-legend.js';
import { type ChartPlacement, getChartMarks, MovableChartMarks } from './chart-placement.js';
import { type ChartReferenceLine, ChartReferences } from './chart-references.js';
import { type NumericViewport, ViewportSurface } from './chart-viewport.js';
import { DifferentialMarks, getDifferentialMarks } from './differential-marks.js';
import { placeLaneReferences } from './lane-references.js';
import type { LinkedChartGetPlotActions } from './linked-actions.js';
import { LinkedTraces, useLinkedLegend } from './linked-legend.js';
import type { LinkedChartHighlight } from './linked-measurements.js';
import type { DrawnChannel, LinkedChartAxis } from './linked-model.js';
import { ChannelPoints } from './linked-points.js';
import { DifferentialBands, MeasurementHighlights } from './measurement-highlights.js';
import { usePlacementMenu } from './placement-menu.js';
import { type ChartLegendPlacement, PlotWithLegend } from './plot-with-legend.js';
import { regionMenuAt } from './region-menu.js';
import { type LinkedChartYAxes, panGutterAxis, zoomGutterAxis } from './use-y-zoom.js';
import { ZeroGuide } from './zero-guide.js';

interface LaneProps {
  visibility: ChartHiddenKeysProps;
  lane: DrawnChannel;
  placement: ChartPlacement;
  width: number;
  height: number;
  view: NumericViewport;
  references: readonly ChartReferenceLine[];
  xTicks: ChartAxisProps['ticks'];
  xLabel: string;
  highlights: readonly LinkedChartHighlight[];
  legendPlacement: ChartLegendPlacement;
  getPlotActions: LinkedChartGetPlotActions | undefined;
  /** The lane's own y axis, which its gutter zooms. */
  yAxis: LinkedChartAxis | undefined;
  yAxes: LinkedChartYAxes;
}

export function markAt<T extends { id: string }>(target: EventTarget, marks: readonly T[]) {
  const id = isElement(target)
    ? target.closest('[data-mark-id]')?.getAttribute('data-mark-id')
    : null;
  return marks.find((mark) => mark.id === id);
}

function LaneAxes({
  lane,
  plot,
  xTicks,
}: {
  lane: DrawnChannel;
  plot: ChartBox;
  xTicks: ChartAxisProps['ticks'];
}) {
  return (
    <>
      <ChartAxis
        position="left"
        offset={plot.left}
        range={lane.y.range}
        ticks={lane.y.ticks()}
        gridLength={plot.right - plot.left}
      />
      <ChartAxis position="bottom" offset={plot.bottom} range={lane.x.range} ticks={xTicks} />
    </>
  );
}

function LaneDrawing({
  settings,
  layers,
  clip,
  marks,
  draggedMark,
  diff,
}: {
  settings: LaneProps;
  layers: ReturnType<typeof useLinkedLegend>;
  clip: string;
  marks: ReturnType<typeof getChartMarks>;
  diff: ReturnType<typeof getDifferentialMarks>;
  draggedMark: string | undefined;
}) {
  const { lane, width, height, placement, references, view, xTicks, highlights } = settings;
  const { channel, y } = lane;
  const { axis } = view;
  const [left, right] = axis.range;
  const [bottom, top] = y.range;
  const plot = { top, bottom, left, right };
  const { direction } = useLocale();
  const fixed = placeLaneReferences({ lane, references, plot, isRtl: direction === 'rtl' });
  return (
    <svg
      {...chartHooks.slot('plot')}
      role="group"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      <defs>
        <clipPath id={clip}>
          <rect x={left} y={top} width={right - left} height={bottom - top} />
        </clipPath>
      </defs>
      <DifferentialBands
        lane={lane}
        readings={placement.differentials.readings}
        selected={placement.selection.current}
      />
      <LaneAxes lane={lane} plot={plot} xTicks={xTicks} />
      <LinkedTraces
        lane={lane}
        layers={layers}
        emphasized={highlights.some(
          (target) => target.type === 'channel' && target.channelId === channel.id,
        )}
        level={fixed.filter((r) => r.axis === 'y')}
        clip={`url(#${clip})`}
      />
      <ChartReferences
        placed={fixed.filter((r) => r.axis === 'x')}
        highlightedKey={placement.selection.current}
      />
      <MeasurementHighlights
        lane={lane}
        highlights={highlights}
        extrema={placement.selection.current === 'p2p'}
        clip={clip}
      />
      <MovableChartMarks
        selection={placement.selection}
        marks={marks}
        view={view}
        lanes={[lane]}
        draggedMark={draggedMark}
      />
      <DifferentialMarks marks={diff} placement={placement} lane={lane} dragged={draggedMark} />
      <ChannelPoints lane={lane} selection={placement.selection} />
      <ZeroGuide guide={settings.yAxes?.guide} plot={plot} axis={lane.axis} />
    </svg>
  );
}

export function LinkedLane(settings: LaneProps) {
  const { lane, placement, view, xLabel, legendPlacement, visibility } = settings;
  const clip = useId();
  const { channel } = lane;
  const layers = useLinkedLegend(channel, visibility);
  const marks = getChartMarks(placement, [lane]);
  const diff = getDifferentialMarks(placement, lane);
  const { yAxis, yAxes } = settings;
  const strings = useText(commonStrings, contentStrings, dashboardStrings, fieldStrings);
  const getItems = usePlacementMenu([lane], placement, {
    view,
    axes: yAxis ? [yAxis] : [],
    yAxes,
    getPlotActions: settings.getPlotActions,
  });
  return (
    <section
      {...hooks.slot('channel', { key: channel.id, 'y-scale': channel.yScale ?? 'linear' })}
      aria-label={channel.label}
      aria-describedby={clip + '-x-label'}
    >
      <span>
        {channel.label}
        {channel.unit ? ' (' + channel.unit + ')' : ''}
      </span>
      <PlotWithLegend legend={layers.legend} placement={legendPlacement}>
        <ViewportSurface
          view={view}
          label={channel.label}
          getItems={getItems}
          startMark={(target) => markAt(target, marks) ?? markAt(target, diff)}
          zoomAt={zoomGutterAxis(yAxes, {
            axes: yAxis ? [yAxis] : [],
            plotLeft: view.axis.range[0],
          })}
          menuAt={regionMenuAt({
            view,
            placement,
            axes: yAxis ? [yAxis] : [],
            yAxes,
            bottom: lane.y.range[0],
            s: strings,
          })}
          dragAt={panGutterAxis(yAxes, {
            axes: yAxis ? [yAxis] : [],
            plotLeft: view.axis.range[0],
          })}
        >
          {(draggedMark) => (
            <LaneDrawing
              settings={settings}
              layers={layers}
              clip={clip}
              marks={marks}
              diff={diff}
              draggedMark={draggedMark}
            />
          )}
        </ViewportSurface>
      </PlotWithLegend>
      <div {...hooks.slot('x-label')} id={clip + '-x-label'}>
        {xLabel}
      </div>
    </section>
  );
}
