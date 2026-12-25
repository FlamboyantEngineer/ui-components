'use client';

import { type PointerEvent, useRef, useState } from 'react';
import { clamp } from '../../utils/clamp.js';
import { measureScale } from '../../utils/element-scale.js';
import type { LinearScale, ScaleInterval } from '../../utils/linear-scale.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import type { NumericViewport } from './chart-viewport.js';
import { type PlotDrag, type PlotDragAt, plotFraction, readPlotPoint } from './use-plot-pointer.js';

/** A mark the pointer moves, such as a cursor, along x or along a y scale. */
export interface PlotGesture {
  axis?: 'x' | 'y';
  scale?: LinearScale;
  id: string;
  move: (x: number) => void;
}

/** Pixels a pointer travels before the press counts as a drag. */
const dragThreshold = 4;

interface ChartDrag {
  press: { x: number; y: number };
  /** The pointer has gone past the threshold: a drag by now, not a press. */
  isMoved: boolean;
  start: number;
  /** Where the pointer was at the last pan. */
  last: number;
  axis: LinearScale;
  markTarget: EventTarget | undefined;
  select: boolean;
  /** A Ctrl+drag of what the plot claims under the press, such as a y axis, and its start height. */
  plotDrag?: { drag: PlotDrag; y: number } | undefined;
}

export function readPointerX(element: HTMLElement, clientX: number, view: NumericViewport) {
  const axis = view.axis;
  return axis.invert(
    axis.range[0] + plotFraction(element, clientX, view) * (axis.range[1] - axis.range[0]),
  );
}

function moveGesture(
  mark: PlotGesture | undefined,
  event: PointerEvent<HTMLDivElement>,
  view: NumericViewport,
) {
  if (!mark) return;
  if (mark.axis !== 'y' || !mark.scale) {
    mark.move(readPointerX(event.currentTarget, event.clientX, view));
    return;
  }
  const point = readPlotPoint(event.currentTarget, event);
  if (!point) return;
  const [bottom, top] = mark.scale.range;
  mark.move(mark.scale.invert(clamp(point.y, top, bottom)));
}

/** A Ctrl+press (Cmd+press) that something in the plot, such as a y axis, takes for its own drag. */
function startPlotDrag(event: PointerEvent<HTMLDivElement>, dragAt: PlotDragAt | undefined) {
  if (!dragAt || !(event.ctrlKey || event.metaKey)) return undefined;
  const point = readPlotPoint(event.currentTarget, event);
  const drag = point ? dragAt(point) : undefined;
  return drag && point ? { drag, y: point.y } : undefined;
}

function movePlotDrag(event: PointerEvent<HTMLDivElement>, plotDrag: ChartDrag['plotDrag']) {
  const point = plotDrag ? readPlotPoint(event.currentTarget, event) : undefined;
  if (plotDrag && point) plotDrag.drag.move(point.y - plotDrag.y, event.altKey);
}

/** Whether two views show equal spans on the displayed scale, apart from rounding. */
function hasEqualSpan(a: LinearScale, b: LinearScale): boolean {
  const width = a.range[1] - a.range[0];
  return Math.abs(a.map(b.domain[1]) - a.map(b.domain[0]) - width) <= width * 1e-6;
}

/**
 * Pans from the view at the press, so a drag past an end of the capture and back returns to where
 * it was. A zoom during the drag starts it again from the zoomed view.
 */
function panView(event: PointerEvent<HTMLDivElement>, drag: ChartDrag, view: NumericViewport) {
  const { axis } = view;
  if (!hasEqualSpan(drag.axis, axis)) {
    drag.axis = axis;
    drag.start = drag.last;
  }
  drag.last = event.clientX;
  const pixels = (drag.start - event.clientX) / measureScale(event.currentTarget).x;
  view.pan(pixels / Math.max(1, axis.range[1] - axis.range[0]), drag.axis);
}

type ActiveGesture = 'panning' | 'selecting' | 'move-mark' | 'move-y' | 'move-axis';

function nameGesture(
  isPlotDrag: boolean,
  mark: PlotGesture | undefined,
  select: boolean,
): ActiveGesture {
  if (isPlotDrag) return 'move-axis';
  if (mark) return mark.axis === 'y' ? 'move-y' : 'move-mark';
  return select ? 'selecting' : 'panning';
}

export function useViewportDrag(
  view: NumericViewport,
  startMark: ((target: EventTarget) => PlotGesture | undefined) | undefined,
  dragAt: PlotDragAt | undefined,
) {
  const [selection, setSelection] = useState<ScaleInterval | null>(null);
  const [active, setActive] = useState<{ gesture: ActiveGesture; markId: string | undefined }>();
  // macOS opens the context menu on the same Control+press that starts an axis drag.
  const ownsPress = useRef(false);
  const finish = (state?: ChartDrag) => {
    state?.plotDrag?.drag.end();
    ownsPress.current = false;
    setActive(undefined);
    setSelection(null);
  };
  const drag = usePointerDrag<HTMLDivElement, ChartDrag>({
    onStart: (event) => {
      const plotDrag = startPlotDrag(event, dragAt);
      const mark = plotDrag ? undefined : startMark?.(event.target);
      const select = event.shiftKey && !mark && !plotDrag;
      if (!plotDrag && !mark && !select && !view.canPan) return null;
      if (select || plotDrag) event.preventDefault();
      ownsPress.current = Boolean(plotDrag);
      setActive({ gesture: nameGesture(Boolean(plotDrag), mark, select), markId: mark?.id });
      return {
        press: { x: event.clientX, y: event.clientY },
        isMoved: false,
        start: event.clientX,
        last: event.clientX,
        axis: view.axis,
        markTarget: mark ? event.target : undefined,
        select,
        plotDrag,
      };
    },
    onMove: (event, state) => {
      const { x, y } = state.press;
      state.isMoved ||= Math.hypot(event.clientX - x, event.clientY - y) >= dragThreshold;
      // A controlled host can replace the marker list or the other cursor during a drag.
      if (state.plotDrag) movePlotDrag(event, state.plotDrag);
      else if (state.markTarget) moveGesture(startMark?.(state.markTarget), event, view);
      else if (state.select) {
        const start = readPointerX(event.currentTarget, state.start, view);
        const end = readPointerX(event.currentTarget, event.clientX, view);
        setSelection([Math.min(start, end), Math.max(start, end)]);
      } else panView(event, state, view);
    },
    onEnd: (event, state, cancelled) => {
      finish(state);
      if (!state.select || cancelled || Math.abs(event.clientX - state.start) < dragThreshold)
        return;
      const start = readPointerX(event.currentTarget, state.start, view);
      const end = readPointerX(event.currentTarget, event.clientX, view);
      view.change([Math.min(start, end), Math.max(start, end)]);
    },
    onCancel: finish,
    cancelsOnEscape: (state) => state.isMoved,
  });
  return { selection, active, drag, ownsPress };
}
