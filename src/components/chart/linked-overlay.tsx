'use client';

import { useId, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { ChartAxis, type ChartAxisProps } from './chart-axis.js';
import { linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartBox } from './chart-layout.js';
import { MovableChartMarks } from './chart-placement.js';
import { ChartReferences, placeReferences } from './chart-references.js';
import { DifferentialMarks } from './differential-marks.js';
import { placeLaneReferences } from './lane-references.js';
import { LinkedTraces, type useChannelVisibility } from './linked-legend.js';
import { axisTitle, type DrawnChannel, type LinkedChartAxis } from './linked-model.js';
import { ChannelPoints } from './linked-points.js';
import { SamplePoints } from './linked-state-trace.js';
import {
  type LinkedPlotMarks,
  type LinkedPlotProps,
  LinkedSurface,
  PlotSvg,
} from './linked-surface.js';
import { DifferentialBands, MeasurementHighlights } from './measurement-highlights.js';
import { hiddenLayers, OverlayLegend } from './overlay-legend.js';
import { ZeroGuide } from './zero-guide.js';

interface OverlayProps extends LinkedPlotProps {
  label: string;
  lanes: readonly DrawnChannel[];
  axes: readonly LinkedChartAxis[];
  visibility: ReturnType<typeof useChannelVisibility>;
}

/** Axes stand side by side left of the plot in channel order. The innermost draws the grid. */
function OverlayAxes({
  axes,
  lanes,
  plot,
  xTicks,
}: {
  axes: readonly LinkedChartAxis[];
  lanes: readonly DrawnChannel[];
  plot: ChartBox;
  xTicks: ChartAxisProps['ticks'];
}) {
  const step = plot.left / Math.max(1, axes.length);
  const x = lanes[0]?.x;
  return (
    <>
      {axes.map((axis, index) => {
        const offset = plot.left - (axes.length - 1 - index) * step;
        const [only] = axis.members;
        const series = axis.members.length === 1 ? lanes.findIndex((l) => l.channel === only) : -1;
        const title = axisTitle(axis);
        return (
          <g
            key={axis.key}
            {...hooks.slot('y-axis', { series: series >= 0 ? series : undefined })}
            aria-hidden="true"
          >
            <ChartAxis
              position="left"
              offset={offset}
              range={axis.y.range}
              ticks={axis.y.ticks()}
              gridLength={index === axes.length - 1 ? plot.right - plot.left : 0}
            />
            <text
              {...hooks.slot('axis-title')}
              direction="ltr"
              x={offset}
              y={plot.top - 8}
              textAnchor="end"
            >
              {title}
            </text>
          </g>
        );
      })}
      {x ? (
        <ChartAxis position="bottom" offset={plot.bottom} range={x.range} ticks={xTicks} />
      ) : null}
    </>
  );
}

function OverlayTraces({
  settings,
  front,
  plot,
  clip,
}: {
  settings: OverlayProps;
  front: Key | undefined;
  plot: ChartBox;
  clip: string;
}) {
  const { lanes, highlights, visibility } = settings;
  const { direction } = useLocale();
  const painted = [...lanes].sort(
    (a, b) => Number(a.channel.id === front) - Number(b.channel.id === front),
  );
  return painted.map((lane) => {
    const hidden = hiddenLayers(visibility, lane.channel);
    const level = placeLaneReferences({ lane, references: [], plot, isRtl: direction === 'rtl' });
    return (
      <g
        key={toKeyIdentity(lane.channel.id)}
        {...hooks.slot('series', { series: lanes.indexOf(lane), key: lane.channel.id })}
      >
        <LinkedTraces
          lane={lane}
          layers={{ front: undefined, visible: (key) => !hidden.has(key) }}
          emphasized={highlights.some(
            (t) => t.type === 'channel' && t.channelId === lane.channel.id,
          )}
          level={level}
          clip={`url(#${clip})`}
        />
      </g>
    );
  });
}

function OverlayMarks({
  settings,
  marks: { marks, differentials, draggedMark },
}: {
  settings: OverlayProps;
  marks: LinkedPlotMarks;
}) {
  const { lanes, placement, view } = settings;
  return (
    <>
      <MovableChartMarks
        selection={placement.selection}
        marks={marks}
        view={view}
        lanes={lanes}
        draggedMark={draggedMark}
      />
      {lanes.map((lane, index) => (
        <g key={index} {...hooks.slot('series', { series: index, key: lane.channel.id })}>
          <DifferentialMarks
            marks={differentials[index] ?? []}
            placement={placement}
            lane={lane}
            dragged={draggedMark}
          />
          <ChannelPoints lane={lane} selection={placement.selection} />
          <SamplePoints lane={lane} lanes={lanes} />
        </g>
      ))}
    </>
  );
}

function OverlayDrawing({
  settings,
  front,
  marks,
  clip,
}: {
  settings: OverlayProps;
  front: Key | undefined;
  marks: LinkedPlotMarks;
  clip: string;
}) {
  const { lanes, axes, width, height, placement, view, references, xTicks, highlights } = settings;
  const { direction } = useLocale();
  const [first] = lanes;
  if (!first) return null;
  const [left, right] = view.axis.range;
  const [bottom, top] = first.y.range;
  const plot = { top, bottom, left, right };
  const isRtl = direction === 'rtl';
  const shared = placeReferences(
    references,
    { map: first.x.map, format: first.x.format, direction: 'x' },
    { plot, isRtl },
  );
  return (
    <PlotSvg width={width} height={height} plot={plot} clip={clip}>
      {lanes.map((lane, index) => (
        <DifferentialBands
          key={index}
          lane={lane}
          readings={placement.differentials.readings.filter(
            (r) => index === 0 || r.differential.axis === 'y',
          )}
          selected={placement.selection.current}
        />
      ))}
      <OverlayAxes axes={axes} lanes={lanes} plot={plot} xTicks={xTicks} />
      <OverlayTraces settings={settings} front={front} plot={plot} clip={clip} />
      <ChartReferences placed={shared} highlightedKey={placement.selection.current} />
      {lanes.map((lane, index) => (
        <g key={index} {...hooks.slot('series', { series: index, key: lane.channel.id })}>
          <MeasurementHighlights
            lane={lane}
            highlights={highlights.filter((t) => index === 0 || t.channelId !== undefined)}
            extrema={placement.selection.current === 'p2p'}
            clip={clip}
          />
        </g>
      ))}
      <OverlayMarks settings={settings} marks={marks} />
      <ZeroGuide guide={settings.yAxes?.guide} plot={plot} />
    </PlotSvg>
  );
}

/** Every channel in one plot over a shared x axis, with a y axis per channel or shared group. */
export function LinkedOverlay({
  setSurface,
  ...settings
}: OverlayProps & {
  /** Receives the element whose width the plot fills, beside the legend. */
  setSurface: (element: HTMLDivElement | null) => void;
}) {
  const { lanes, axes, label, xLabel, visibility } = settings;
  const clip = useId();
  const [front, setFront] = useState<Key>();
  return (
    <section {...hooks.slot('overlay')} aria-label={label} aria-describedby={clip + '-x-label'}>
      <div {...hooks.slot('surface')} ref={setSurface}>
        <LinkedSurface lanes={lanes} axes={axes} label={label} settings={settings}>
          {(marks) => (
            <OverlayDrawing settings={settings} front={front} marks={marks} clip={clip} />
          )}
        </LinkedSurface>
        <div {...hooks.slot('x-label')} id={clip + '-x-label'}>
          {xLabel}
        </div>
      </div>
      <OverlayLegend lanes={lanes} visibility={visibility} onHighlight={setFront} />
    </section>
  );
}
