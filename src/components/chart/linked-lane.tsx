'use client';

import { useId } from 'react';
import { useLocale } from '../../primitives/index.js';
import { ChartAxis, type ChartAxisProps } from './chart-axis.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartBox } from './chart-layout.js';
import type { ChartHiddenKeysProps } from './chart-legend.js';
import { MovableChartMarks } from './chart-placement.js';
import { ChartReferences } from './chart-references.js';
import { DifferentialMarks } from './differential-marks.js';
import { placeLaneReferences } from './lane-references.js';
import { LinkedTraces, useLinkedLegend } from './linked-legend.js';
import { channelTitle, type DrawnChannel, type LinkedChartAxis } from './linked-model.js';
import { ChannelPoints } from './linked-points.js';
import { SamplePoints } from './linked-state-trace.js';
import {
  type LinkedPlotMarks,
  type LinkedPlotProps,
  LinkedSurface,
  PlotSvg,
} from './linked-surface.js';
import { DifferentialBands, MeasurementHighlights } from './measurement-highlights.js';
import { type ChartLegendPlacement, PlotWithLegend } from './plot-with-legend.js';
import { ZeroGuide } from './zero-guide.js';

interface LaneProps extends LinkedPlotProps {
  visibility: ChartHiddenKeysProps;
  lane: DrawnChannel;
  legendPlacement: ChartLegendPlacement;
  /** The lane's own y axis, which its gutter zooms. */
  yAxis: LinkedChartAxis | undefined;
  /** Every lane of the chart, among which a sampled lane finds its clock. */
  allLanes: readonly DrawnChannel[];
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
  marks: { marks, differentials, draggedMark },
}: {
  settings: LaneProps;
  layers: ReturnType<typeof useLinkedLegend>;
  clip: string;
  marks: LinkedPlotMarks;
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
    <PlotSvg width={width} height={height} plot={plot} clip={clip}>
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
      <DifferentialMarks
        marks={differentials[0] ?? []}
        placement={placement}
        lane={lane}
        dragged={draggedMark}
      />
      <ChannelPoints lane={lane} selection={placement.selection} />
      <SamplePoints lane={lane} lanes={settings.allLanes} />
      <ZeroGuide guide={settings.yAxes?.guide} plot={plot} axis={lane.axis} />
    </PlotSvg>
  );
}

export function LinkedLane(settings: LaneProps) {
  const { lane, yAxis, xLabel, legendPlacement, visibility } = settings;
  const clip = useId();
  const { channel } = lane;
  const layers = useLinkedLegend(channel, visibility);
  return (
    <section
      {...hooks.slot('channel', { key: channel.id, 'y-scale': channel.yScale ?? 'linear' })}
      aria-label={channel.label}
      aria-describedby={clip + '-x-label'}
    >
      <span>{channelTitle(channel)}</span>
      <PlotWithLegend legend={layers.legend} placement={legendPlacement}>
        <LinkedSurface
          lanes={[lane]}
          axes={yAxis ? [yAxis] : []}
          label={channel.label}
          settings={settings}
        >
          {(marks) => <LaneDrawing settings={settings} layers={layers} clip={clip} marks={marks} />}
        </LinkedSurface>
      </PlotWithLegend>
      <div {...hooks.slot('x-label')} id={clip + '-x-label'}>
        {xLabel}
      </div>
    </section>
  );
}
