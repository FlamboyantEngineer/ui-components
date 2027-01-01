'use client';

import { useId } from 'react';
import { useLocale } from '../../primitives/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { ChartAxis } from './chart-axis.js';
import { chartAxisHooks, linkedChartHooks as hooks } from './chart-hooks.js';
import type { ChartBox } from './chart-layout.js';
import { MovableChartMarks } from './chart-placement.js';
import { ChartReferences, placeReferences } from './chart-references.js';
import { DifferentialMarks } from './differential-marks.js';
import { placeLaneReferences } from './lane-references.js';
import { LinkedTraces } from './linked-legend.js';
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
import { rowTicks } from './rows-model.js';
import type { GutterAxisAt } from './use-y-zoom.js';
import { ZeroGuide } from './zero-guide.js';

interface RowsProps extends LinkedPlotProps {
  label: string;
  lanes: readonly DrawnChannel[];
  axes: readonly LinkedChartAxis[];
}

/** Half a label's height: a row's end label moves in so it stays inside its row. */
const labelReach = 6;
const tickLength = 4;
const labelGap = 8;
const allVisible = { front: undefined, visible: () => true };

/** In the gutter, the axis of the row under the pointer. */
function rowAxisAt(axes: readonly LinkedChartAxis[], plotLeft: number): GutterAxisAt {
  return (point) => {
    if (point.x >= plotLeft) return undefined;
    return axes.find(({ y: { range } }) => point.y >= range[1] && point.y < range[0]);
  };
}

/** An amplitude row's miniature y axis: its first and last nice tick, labels kept in the row. */
function RowAxis({ lane, left, locale }: { lane: DrawnChannel; left: number; locale: string }) {
  const [bottom, top] = lane.y.range;
  const ticks = rowTicks(lane.y, { format: lane.channel.formatY, locale });
  return (
    <g {...chartAxisHooks.root({ data: { position: 'left' } })} direction="ltr" aria-hidden="true">
      <line {...chartAxisHooks.slot('line')} x1={left} x2={left} y1={top + 2} y2={bottom - 2} />
      {ticks.map((tick) => {
        const y = Math.min(bottom - labelReach, Math.max(top + labelReach, tick.position));
        return (
          <g key={toKeyIdentity(tick.value)}>
            <line
              {...chartAxisHooks.slot('tick')}
              x1={left - tickLength}
              x2={left}
              y1={tick.position}
              y2={tick.position}
            />
            <text
              {...chartAxisHooks.slot('label')}
              x={left - labelGap}
              y={y}
              textAnchor="end"
              dominantBaseline="middle"
            >
              {tick.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** A row's name at the gutter's start, its rule above (but the first's) and its miniature axis. */
function RowFrame({ lane, index, plot }: { lane: DrawnChannel; index: number; plot: ChartBox }) {
  const { locale } = useLocale();
  const [bottom, top] = lane.y.range;
  return (
    <g {...hooks.slot('series', { series: index, key: lane.channel.id })}>
      {index > 0 ? (
        <line {...hooks.slot('row-separator')} x1={0} x2={plot.right} y1={top} y2={top} />
      ) : null}
      <text
        {...hooks.slot('row-name')}
        direction="ltr"
        x={0}
        y={(top + bottom) / 2}
        dominantBaseline="middle"
      >
        {channelTitle(lane.channel)}
      </text>
      {lane.model ? null : <RowAxis lane={lane} left={plot.left} locale={locale} />}
    </g>
  );
}

function RowTraces({ settings, clip }: { settings: RowsProps; clip: string }) {
  const { lanes, highlights } = settings;
  const { direction } = useLocale();
  return lanes.map((lane, index) => {
    const [bottom, top] = lane.y.range;
    const plot = { top, bottom, left: lane.x.range[0], right: lane.x.range[1] };
    const level = placeLaneReferences({ lane, references: [], plot, isRtl: direction === 'rtl' });
    return (
      <g
        key={toKeyIdentity(lane.channel.id)}
        {...hooks.slot('series', { series: index, key: lane.channel.id })}
      >
        <defs>
          <clipPath id={`${clip}-${index}`}>
            <rect x={plot.left} y={top} width={plot.right - plot.left} height={bottom - top} />
          </clipPath>
        </defs>
        <LinkedTraces
          lane={lane}
          layers={allVisible}
          emphasized={highlights.some(
            (t) => t.type === 'channel' && t.channelId === lane.channel.id,
          )}
          level={level}
          clip={`url(#${clip}-${index})`}
        />
        <MeasurementHighlights
          lane={lane}
          highlights={highlights.filter((t) => index === 0 || t.channelId !== undefined)}
          extrema={settings.placement.selection.current === 'p2p'}
          clip={`${clip}-${index}`}
        />
      </g>
    );
  });
}

function RowMarks({ settings, marks }: { settings: RowsProps; marks: LinkedPlotMarks }) {
  const { lanes, placement, view } = settings;
  return (
    <>
      <MovableChartMarks
        selection={placement.selection}
        marks={marks.marks}
        view={view}
        lanes={lanes}
        draggedMark={marks.draggedMark}
      />
      {lanes.map((lane, index) => (
        <g key={index} {...hooks.slot('series', { series: index, key: lane.channel.id })}>
          <DifferentialMarks
            marks={marks.differentials[index] ?? []}
            placement={placement}
            lane={lane}
            dragged={marks.draggedMark}
          />
          <ChannelPoints lane={lane} selection={placement.selection} />
          <SamplePoints lane={lane} lanes={lanes} />
        </g>
      ))}
    </>
  );
}

function RowsDrawing({
  settings,
  marks,
  clip,
}: {
  settings: RowsProps;
  marks: LinkedPlotMarks;
  clip: string;
}) {
  const { lanes, width, height, placement, view, references, xTicks } = settings;
  const { direction } = useLocale();
  const first = lanes[0];
  const last = lanes.at(-1);
  if (!first || !last) return null;
  const [left, right] = view.axis.range;
  const plot = { top: first.y.range[1], bottom: last.y.range[0], left, right };
  const shared = placeReferences(
    references,
    { map: first.x.map, format: first.x.format, direction: 'x' },
    { plot, isRtl: direction === 'rtl' },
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
      <ChartAxis
        position="bottom"
        offset={plot.bottom}
        range={first.x.range}
        ticks={xTicks}
        gridLength={plot.bottom - plot.top}
      />
      {lanes.map((lane, index) => (
        <RowFrame key={toKeyIdentity(lane.channel.id)} lane={lane} index={index} plot={plot} />
      ))}
      <RowTraces settings={settings} clip={clip} />
      <ChartReferences placed={shared} highlightedKey={placement.selection.current} />
      <RowMarks settings={settings} marks={marks} />
      <ZeroGuide guide={settings.yAxes?.guide} plot={plot} />
    </PlotSvg>
  );
}

/**
 * Every channel as a compact row of one plot: names in the gutter, a rule between rows, one x
 * axis below and the cursor names once above the first row (UIC-CHART-15.10).
 */
export function LinkedRows(settings: RowsProps) {
  const { lanes, axes, label, xLabel, view } = settings;
  const clip = useId();
  return (
    <section {...hooks.slot('rows')} aria-label={label} aria-describedby={clip + '-x-label'}>
      <LinkedSurface
        lanes={lanes}
        axes={axes}
        label={label}
        settings={settings}
        axisAt={rowAxisAt(axes, view.axis.range[0])}
      >
        {(marks) => <RowsDrawing settings={settings} marks={marks} clip={clip} />}
      </LinkedSurface>
      <div {...hooks.slot('x-label')} id={clip + '-x-label'}>
        {xLabel}
      </div>
    </section>
  );
}
