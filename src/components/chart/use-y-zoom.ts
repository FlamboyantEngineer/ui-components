'use client';

import { useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { clamp } from '../../utils/clamp.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import type { LinkedChartAxis } from './linked-model.js';
import type { PlotDrag, PlotDragAt, PlotPoint, PlotZoomAt } from './use-plot-pointer.js';
import {
  findGutterAxis,
  offsetAxisDomain,
  placeZeroAt,
  replaceAxisRange,
  snapAxisZero,
  zoomAxisDomain,
} from './y-zoom.js';

export interface LinkedChartYZoomProps {
  /** Ctrl+wheel over a y axis zooms that axis around the pointer. Off by default. */
  allowsYZoom?: boolean | undefined;
  /**
   * Ctrl+drag (or Cmd+drag) over a y axis slides that axis's range, snapping its zero to the plot's
   * middle and to other axes' zeros. Off by default.
   */
  allowsYPan?: boolean | undefined;
  /** Visible y ranges by `getYAxisKey(channel, layout)`, controlled. */
  yRanges?: ReadonlyMap<string, ScaleInterval> | undefined;
  defaultYRanges?: ReadonlyMap<string, ScaleInterval> | undefined;
  /** Receives every axis's changed range after a zoom, pan or reset. Axes at home are left out. */
  onYRangesChange?: ((ranges: ReadonlyMap<string, ScaleInterval>) => void) | undefined;
}

const noRanges: ReadonlyMap<string, ScaleInterval> = new Map();

/** A linear axis whose view holds its zero, which another axis's zero can align with. */
export function showsZero(axis: LinkedChartAxis) {
  const [low, high] = axis.y.domain;
  return axis.kind === 'linear' && low <= 0 && high >= 0;
}

/** Snap heights for `axis`'s zero: the plot's middle, then the zero of every other axis showing it. */
function zeroTargets(axis: LinkedChartAxis, axes: readonly LinkedChartAxis[]) {
  const [bottom, top] = axis.y.range;
  const others = axes.flatMap((other) =>
    other !== axis && showsZero(other) ? [other.y.map(0)] : [],
  );
  return [(bottom + top) / 2, ...others];
}

/** The host's y ranges, and the wheel, drag, menu and dialog actions that change them. */
export function useYRanges(props: LinkedChartYZoomProps) {
  const [ranges, setRanges] = useControllableState(
    props.yRanges,
    props.defaultYRanges ?? noRanges,
    props.onYRangesChange,
  );
  // The height a dragged axis's zero snapped to, drawn as a guide until the drag ends.
  const [guide, setGuide] = useState<{ axis: string; y: number }>();
  const [rangeAxis, setRangeAxis] = useState<string>();
  const set = (axis: LinkedChartAxis, next: ScaleInterval) => {
    const { domain } = axis.y;
    if (next[0] !== domain[0] || next[1] !== domain[1])
      setRanges(replaceAxisRange(ranges, axis, next));
  };
  const zoom = (axis: LinkedChartAxis, { anchor, factor }: { anchor: number; factor: number }) => {
    const { domain } = axis.y;
    set(axis, zoomAxisDomain({ domain, home: axis.home, kind: axis.kind, factor, anchor }));
  };
  const startPan = (axis: LinkedChartAxis, axes: readonly LinkedChartAxis[]): PlotDrag => {
    const { domain, range } = axis.y;
    const { kind } = axis;
    const targets = zeroTargets(axis, axes);
    return {
      move: (pixels, free) => {
        const moved = offsetAxisDomain({ domain, kind, range, pixels });
        const snapped = free
          ? { domain: moved }
          : snapAxisZero({ domain: moved, kind, range, targets });
        setGuide(snapped.guide === undefined ? undefined : { axis: axis.key, y: snapped.guide });
        setRanges(replaceAxisRange(ranges, axis, snapped.domain));
      },
      end: () => setGuide(undefined),
    };
  };
  /** Draws `axis`'s zero at `pixel`, keeping its span. */
  const placeZero = (axis: LinkedChartAxis, pixel: number) => {
    const { domain, range } = axis.y;
    set(axis, placeZeroAt(domain[1] - domain[0], range, pixel));
  };
  return {
    ranges,
    actions: {
      zoom: props.allowsYZoom ? zoom : undefined,
      startPan: props.allowsYPan ? startPan : undefined,
      placeZero: props.allowsYPan ? placeZero : undefined,
      guide,
      /** Keeps `next` as `axis`'s range, as the Set range dialog applies it. */
      setRange: (axis: LinkedChartAxis, next: ScaleInterval) =>
        setRanges(replaceAxisRange(ranges, axis, next)),
      /** The key of the axis whose Set range dialog is open, if any. */
      rangeAxis,
      openRange: (axis: LinkedChartAxis) => setRangeAxis(axis.key),
      closeRange: () => setRangeAxis(undefined),
      reset: () => setRanges(noRanges),
      resetAxis: (axis: LinkedChartAxis) => setRanges(replaceAxisRange(ranges, axis, axis.home)),
      isAxisChanged: (axis: LinkedChartAxis) => ranges.has(axis.key),
      isChanged: ranges.size > 0,
    },
  };
}

export type LinkedChartYAxes = ReturnType<typeof useYRanges>['actions'];

/** Finds the y axis whose gutter strip lies under a point, if any. */
export type GutterAxisAt = (point: PlotPoint) => LinkedChartAxis | undefined;

/** The axis whose gutter, one of equal widths left of `plotLeft`, lies under a point. */
export function gutterAxisAt(axes: readonly LinkedChartAxis[], plotLeft: number): GutterAxisAt {
  return (point) => {
    const index = findGutterAxis(point.x, { plotLeft, count: axes.length });
    return index === undefined ? undefined : axes[index];
  };
}

/** Starts sliding the axis whose gutter is under a Ctrl+press, when the host allows y pan. */
export function panGutterAxis(
  yAxes: LinkedChartYAxes,
  { axes, axisAt }: { axes: readonly LinkedChartAxis[]; axisAt: GutterAxisAt },
): PlotDragAt | undefined {
  const { startPan } = yAxes;
  if (!startPan) return undefined;
  return (point) => {
    const axis = axisAt(point);
    return axis ? startPan(axis, axes) : undefined;
  };
}

/** Zooms the axis whose gutter is under a Ctrl+wheel. */
export function zoomGutterAxis(
  yAxes: LinkedChartYAxes,
  axisAt: GutterAxisAt,
): PlotZoomAt | undefined {
  const { zoom } = yAxes;
  if (!zoom) return undefined;
  return (point, factor) => {
    const axis = axisAt(point);
    if (!axis) return false;
    const [bottom, top] = axis.y.range;
    zoom(axis, { anchor: axis.y.invert(clamp(point.y, top, bottom)), factor });
    return true;
  };
}

/**
 * The label margin, which never narrows while a y axis is zoomed or moved, so the plot and its gutters
 * stay put under the pointer as zoomed labels gain and lose digits.
 */
export function useHeldMargin(measured: number, isChanged: boolean) {
  const [held, setHeld] = useState(measured);
  const margin = isChanged ? Math.max(measured, held) : measured;
  // Adjusting state while rendering keeps the plot from drawing once at the narrower margin.
  if (held !== margin) setHeld(margin);
  return margin;
}
