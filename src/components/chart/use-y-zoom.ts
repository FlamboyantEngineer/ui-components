'use client';

import { useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { Key } from '../../core/props.js';
import { clamp } from '../../utils/clamp.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import type { LinkedChartAxis } from './linked-model.js';
import type { PlotZoomAt } from './use-plot-pointer.js';
import { findGutterAxis, replaceAxisRange, zoomAxisDomain } from './y-zoom.js';

export interface LinkedChartYZoomProps {
  /** Ctrl+wheel over a y axis zooms that axis around the pointer. Off by default. */
  allowsYZoom?: boolean | undefined;
  /** Visible y ranges by axis id (a shared overlay `yAxis`, otherwise the channel id), controlled. */
  yRanges?: ReadonlyMap<Key, ScaleInterval> | undefined;
  defaultYRanges?: ReadonlyMap<Key, ScaleInterval> | undefined;
  /** Receives every axis's zoomed range after a zoom or reset. Axes at home are left out. */
  onYRangesChange?: ((ranges: ReadonlyMap<Key, ScaleInterval>) => void) | undefined;
}

const noRanges: ReadonlyMap<Key, ScaleInterval> = new Map();

/** The host's y ranges, and the wheel and menu actions that change them. */
export function useYRanges(props: LinkedChartYZoomProps) {
  const [ranges, setRanges] = useControllableState(
    props.yRanges,
    props.defaultYRanges ?? noRanges,
    props.onYRangesChange,
  );
  const zoom = (axis: LinkedChartAxis, { anchor, factor }: { anchor: number; factor: number }) => {
    const { domain } = axis.y;
    const next = zoomAxisDomain({ domain, home: axis.home, kind: axis.kind, factor, anchor });
    if (next[0] !== domain[0] || next[1] !== domain[1])
      setRanges(replaceAxisRange(ranges, axis, next));
  };
  return {
    ranges,
    /** Undefined unless the host allows y zoom. */
    actions: props.allowsYZoom
      ? { zoom, reset: () => setRanges(noRanges), isZoomed: ranges.size > 0 }
      : undefined,
  };
}

export type LinkedChartYZoom = ReturnType<typeof useYRanges>['actions'];

/** Zooms the axis whose gutter, one of equal widths left of `plotLeft`, is under a Ctrl+wheel. */
export function zoomGutterAxis(
  yZoom: LinkedChartYZoom,
  { axes, plotLeft }: { axes: readonly LinkedChartAxis[]; plotLeft: number },
): PlotZoomAt | undefined {
  if (!yZoom) return undefined;
  return (point, factor) => {
    const index = findGutterAxis(point.x, { plotLeft, count: axes.length });
    const axis = index === undefined ? undefined : axes[index];
    if (!axis) return false;
    const [bottom, top] = axis.y.range;
    yZoom.zoom(axis, { anchor: axis.y.invert(clamp(point.y, top, bottom)), factor });
    return true;
  };
}

/**
 * The label margin, which never narrows while a y axis is zoomed, so the plot and its gutters
 * stay put under the pointer as zoomed labels gain and lose digits.
 */
export function useHeldMargin(measured: number, isZoomed: boolean) {
  const [held, setHeld] = useState(measured);
  const margin = isZoomed ? Math.max(measured, held) : measured;
  // Adjusting state while rendering keeps the plot from drawing once at the narrower margin.
  if (held !== margin) setHeld(margin);
  return margin;
}
