'use client';

// The plot surface a stacked lane and an overlay share: its drawing's frame, its marks and what the
// pointer and the menus do on it (specs/CHART.md).

import type { ReactNode } from 'react';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  dashboardStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { isElement } from '../../utils/is-element.js';
import type { ChartAxisProps } from './chart-axis.js';
import { chartHooks } from './chart-hooks.js';
import type { ChartBox } from './chart-layout.js';
import { type ChartPlacement, getChartMarks } from './chart-placement.js';
import type { ChartReferenceLine } from './chart-references.js';
import { type NumericViewport, ViewportSurface } from './chart-viewport.js';
import { getDifferentialMarks } from './differential-marks.js';
import type { LinkedChartGetPlotActions } from './linked-actions.js';
import type { LinkedChartHighlight } from './linked-measurements.js';
import type { DrawnChannel, LinkedChartAxis } from './linked-model.js';
import { usePlacementMenu } from './placement-menu.js';
import { regionMenuAt } from './region-menu.js';
import type { BusRadixes } from './use-bus-radix.js';
import {
  type GutterAxisAt,
  gutterAxisAt,
  type LinkedChartYAxes,
  panGutterAxis,
  zoomGutterAxis,
} from './use-y-zoom.js';

/** What a linked chart gives each of its plots, stacked or overlaid. */
export interface LinkedPlotProps {
  placement: ChartPlacement;
  width: number;
  height: number;
  view: NumericViewport;
  references: readonly ChartReferenceLine[];
  xTicks: ChartAxisProps['ticks'];
  xLabel: string;
  highlights: readonly LinkedChartHighlight[];
  getPlotActions: LinkedChartGetPlotActions | undefined;
  yAxes: LinkedChartYAxes;
  radixes: BusRadixes;
}

/** The movable marks of a plot, for its drawing. */
export interface LinkedPlotMarks {
  marks: ReturnType<typeof getChartMarks>;
  /** The differential endpoints on each lane; those along x stand on the first one only. */
  differentials: Array<ReturnType<typeof getDifferentialMarks>>;
  draggedMark: string | undefined;
}

function markAt<T extends { id: string }>(target: EventTarget, marks: readonly T[]) {
  const id = isElement(target)
    ? target.closest('[data-mark-id]')?.getAttribute('data-mark-id')
    : null;
  return marks.find((mark) => mark.id === id);
}

/** The surface of one plot over `lanes`, whose gutter holds `axes`. */
export function LinkedSurface({
  lanes,
  axes,
  label,
  settings,
  axisAt: findAxis,
  children,
}: {
  lanes: readonly DrawnChannel[];
  axes: readonly LinkedChartAxis[];
  label: string;
  /** Finds the axis under a gutter point; by default equal strips left of the plot, one per axis. */
  axisAt?: GutterAxisAt | undefined;
  settings: LinkedPlotProps;
  children: (marks: LinkedPlotMarks) => ReactNode;
}) {
  const { placement, view, yAxes, radixes, getPlotActions } = settings;
  const s = useText(commonStrings, contentStrings, dashboardStrings, fieldStrings);
  const getItems = usePlacementMenu(lanes, placement, {
    view,
    axes,
    yAxes,
    radixes,
    getPlotActions,
  });
  const marks = getChartMarks(placement, lanes);
  const differentials = lanes.map((lane, index) =>
    getDifferentialMarks(placement, lane).filter((mark) => index === 0 || mark.axis === 'y'),
  );
  const axisAt = findAxis ?? gutterAxisAt(axes, view.axis.range[0]);
  return (
    <ViewportSurface
      view={view}
      label={label}
      getItems={getItems}
      startMark={(target) => markAt(target, marks) ?? markAt(target, differentials.flat())}
      zoomAt={zoomGutterAxis(yAxes, axisAt)}
      menuAt={regionMenuAt({
        view,
        placement,
        axes,
        yAxes,
        radixes,
        axisAt,
        bottom: Math.max(0, ...lanes.map((lane) => lane.y.range[0])),
        s,
      })}
      dragAt={panGutterAxis(yAxes, { axes, axisAt })}
    >
      {(draggedMark) => children({ marks, differentials, draggedMark })}
    </ViewportSurface>
  );
}

/** A plot's drawing, with the clip path `clip` around its data area. */
export function PlotSvg({
  width,
  height,
  plot,
  clip,
  children,
}: {
  width: number;
  height: number;
  plot: ChartBox;
  clip: string;
  children: ReactNode;
}) {
  const { left, right, top, bottom } = plot;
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
      {children}
    </svg>
  );
}
