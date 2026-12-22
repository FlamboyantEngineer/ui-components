'use client';

import { useId, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  dashboardStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { ChartAxis, type ChartAxisProps } from './chart-axis.js';
import { chartHooks, linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartBox } from './chart-layout.js';
import { type ChartPlacement, getChartMarks, MovableChartMarks } from './chart-placement.js';
import { type ChartReferenceLine, ChartReferences, placeReferences } from './chart-references.js';
import { type NumericViewport, ViewportSurface } from './chart-viewport.js';
import { DifferentialMarks, getDifferentialMarks } from './differential-marks.js';
import { placeLaneReferences } from './lane-references.js';
import type { LinkedChartGetPlotActions } from './linked-actions.js';
import { markAt } from './linked-lane.js';
import { LinkedTraces, type useChannelVisibility } from './linked-legend.js';
import type { LinkedChartHighlight } from './linked-measurements.js';
import type { DrawnChannel, LinkedChartAxis } from './linked-model.js';
import { ChannelPoints } from './linked-points.js';
import { DifferentialBands, MeasurementHighlights } from './measurement-highlights.js';
import { hiddenLayers, OverlayLegend } from './overlay-legend.js';
import { usePlacementMenu } from './placement-menu.js';
import { regionMenuAt } from './region-menu.js';
import { type LinkedChartYAxes, panGutterAxis, zoomGutterAxis } from './use-y-zoom.js';
import { ZeroGuide } from './zero-guide.js';

interface OverlayProps {
  label: string;
  lanes: readonly DrawnChannel[];
  axes: readonly LinkedChartAxis[];
  visibility: ReturnType<typeof useChannelVisibility>;
  placement: ChartPlacement;
  view: NumericViewport;
  width: number;
  height: number;
  references: readonly ChartReferenceLine[];
  xTicks: ChartAxisProps['ticks'];
  xLabel: string;
  highlights: readonly LinkedChartHighlight[];
  getPlotActions: LinkedChartGetPlotActions | undefined;
  yAxes: LinkedChartYAxes;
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
        const title = only?.unit ?? only?.label;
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
  draggedMark,
}: {
  settings: OverlayProps;
  draggedMark: string | undefined;
}) {
  const { lanes, placement, view } = settings;
  return (
    <>
      <MovableChartMarks
        selection={placement.selection}
        marks={getChartMarks(placement, lanes)}
        view={view}
        lanes={lanes}
        draggedMark={draggedMark}
      />
      {lanes.map((lane, index) => (
        <g key={index} {...hooks.slot('series', { series: index, key: lane.channel.id })}>
          <DifferentialMarks
            marks={getDifferentialMarks(placement, lane).filter(
              (m) => index === 0 || m.axis === 'y',
            )}
            placement={placement}
            lane={lane}
            dragged={draggedMark}
          />
          <ChannelPoints lane={lane} selection={placement.selection} />
        </g>
      ))}
    </>
  );
}

function OverlayDrawing({
  settings,
  front,
  draggedMark,
  clip,
}: {
  settings: OverlayProps;
  front: Key | undefined;
  draggedMark: string | undefined;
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
      <OverlayMarks settings={settings} draggedMark={draggedMark} />
      <ZeroGuide guide={settings.yAxes?.guide} plot={plot} />
    </svg>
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
  const { lanes, axes, placement, view, label, xLabel, visibility, getPlotActions, yAxes } =
    settings;
  const clip = useId();
  const [front, setFront] = useState<Key>();
  const marks = getChartMarks(placement, lanes);
  const diff = lanes.flatMap((lane, index) =>
    getDifferentialMarks(placement, lane).filter((m) => index === 0 || m.axis === 'y'),
  );
  const strings = useText(commonStrings, contentStrings, dashboardStrings, fieldStrings);
  const getItems = usePlacementMenu(lanes, placement, { view, axes, yAxes, getPlotActions });
  return (
    <section {...hooks.slot('overlay')} aria-label={label} aria-describedby={clip + '-x-label'}>
      <div {...hooks.slot('surface')} ref={setSurface}>
        <ViewportSurface
          view={view}
          label={label}
          getItems={getItems}
          startMark={(target) => markAt(target, marks) ?? markAt(target, diff)}
          zoomAt={zoomGutterAxis(yAxes, { axes, plotLeft: view.axis.range[0] })}
          menuAt={regionMenuAt({
            view,
            placement,
            axes,
            yAxes,
            bottom: lanes[0]?.y.range[0] ?? 0,
            s: strings,
          })}
          dragAt={panGutterAxis(yAxes, { axes, plotLeft: view.axis.range[0] })}
        >
          {(draggedMark) => (
            <OverlayDrawing
              settings={settings}
              front={front}
              draggedMark={draggedMark}
              clip={clip}
            />
          )}
        </ViewportSurface>
        <div {...hooks.slot('x-label')} id={clip + '-x-label'}>
          {xLabel}
        </div>
      </div>
      <OverlayLegend lanes={lanes} visibility={visibility} onHighlight={setFront} />
    </section>
  );
}
