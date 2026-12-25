'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useControllableState } from '../core/controllable-state.js';
import {
  type CanvasPoint,
  type CanvasRect,
  type CanvasViewport,
  fitCanvasViewport,
  toCanvasPoint,
  zoomCanvasViewport,
} from './canvas-viewport.js';
import { clamp } from './clamp.js';
import { toLocalPoint } from './element-scale.js';
import { requireDefined } from './require-defined.js';
import { useElementSize } from './use-element-size.js';
import { useLatest } from './use-latest.js';
import { usePinch } from './use-pinch.js';
import { findWheelScroller, toWheelPixels } from './wheel-scroll.js';
import { defaultZoomLevels, findNextZoomLevel } from './zoom-levels.js';

interface CanvasViewOptions {
  /** Pan in viewport pixels and zoom in percent, controlled. */
  viewport?: CanvasViewport | undefined;
  /** Initial pan and zoom, uncontrolled. Without either viewport, fit the first measured bounds. */
  defaultViewport?: CanvasViewport | undefined;
  /** Receives every requested view, including fitting. */
  onViewportChange?: ((viewport: CanvasViewport) => void) | undefined;
  /** The viewport element, once mounted. */
  element: HTMLElement | null;
  /** Content bounds in canvas coordinates. Without bounds, fitting does nothing. */
  bounds?: CanvasRect | null | undefined;
  /**
   * How much of the view's foot, in screen pixels, something drawn over it would take from the
   * content in a fitted view; fitting then keeps the content above it.
   */
  measureCoveredFoot?: ((fitted: CanvasViewport) => number) | undefined;
}

export interface CanvasView {
  /** The view to render. */
  viewport: CanvasViewport;
  /** Replace pan and zoom together. */
  setViewport: (viewport: CanvasViewport) => void;
  /** Pans by screen pixels from the last requested view, which may not have rendered yet. */
  panBy: (delta: CanvasPoint) => void;
  /** Multiplies the last requested zoom by `factor` around a point of the viewport element. */
  zoomBy: (factor: number, at: CanvasPoint) => void;
  /** Zooms to `zoom` percent around a point of the viewport element, by default its centre. */
  zoomTo: (zoom: number, at?: CanvasPoint) => void;
  /** Zooms to the next zoom level up (`1`) or down (`-1`). */
  stepZoom: (direction: 1 | -1) => void;
  /** Maps a client point to a point on the drawn canvas. */
  toContentPoint: (clientX: number, clientY: number) => CanvasPoint;
  /** Centres the content within the measured viewport. */
  fit: () => void;
  /** Pans the least that brings a box, in canvas coordinates, into view. */
  reveal: (rect: CanvasRect) => void;
  /** The size of the viewport element, or null before it is measured. */
  size: { width: number; height: number } | null;
}

const canvasZoomRange = [
  requireDefined(defaultZoomLevels[0]),
  requireDefined(defaultZoomLevels.at(-1)),
] as const;

const fitPadding = 24;
const revealMargin = 16;
const wheelZoomRate = 1 / 300;
const startViewport: CanvasViewport = { x: 0, y: 0, zoom: 100 };

/** The pan offset along one axis that brings `[start, end]` inside `[0, size]`. */
function revealAxis(offset: number, [start, end]: [number, number], size: number): number {
  if (start < revealMargin) return offset + revealMargin - start;
  if (end > size - revealMargin)
    return offset - Math.min(end - size + revealMargin, start - revealMargin);
  return offset;
}

function localPoint(element: HTMLElement | null, clientX: number, clientY: number) {
  const point = toLocalPoint(element, { x: clientX, y: clientY });
  return { x: point.x - (element?.clientLeft ?? 0), y: point.y - (element?.clientTop ?? 0) };
}

/**
 * The wheel pans the view, or zooms it around the pointer with Ctrl or Command, in pixels whatever
 * unit it comes in. A wheel a control inside already handled (its default prevented) is left alone,
 * and so is a pan that a scrollable element under the pointer, such as a text area in a node, can
 * still take; once that element reaches its end, the view pans.
 */
function useWheel(element: HTMLElement | null, state: CanvasView): void {
  const latest = useLatest(state);
  useEffect(() => {
    if (!element) return undefined;
    // React registers wheel listeners as passive, so only a native listener can keep the page from
    // scrolling or zooming.
    const onWheel = (event: WheelEvent) => {
      if (event.defaultPrevented) return;
      const { panBy, zoomBy, size } = latest.current;
      const step = toWheelPixels(event, size ?? { width: 0, height: 0 });
      const isZoom = event.ctrlKey || event.metaKey;
      if (!isZoom && findWheelScroller(event.target, element, step)) return;
      event.preventDefault();
      if (isZoom) {
        const at = localPoint(element, event.clientX, event.clientY);
        zoomBy(2 ** (-step.y * wheelZoomRate), at);
        return;
      }
      panBy({ x: -step.x, y: -step.y });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [element, latest]);
}

/** Two fingers zoom the view around the point between them and carry it along with that point. */
function useViewPinch(element: HTMLElement | null, { panBy, zoomBy }: CanvasView): void {
  usePinch(element, ({ factor, from, to }) => {
    const start = localPoint(element, from.x, from.y);
    const at = localPoint(element, to.x, to.y);
    if (at.x !== start.x || at.y !== start.y) panBy({ x: at.x - start.x, y: at.y - start.y });
    if (factor !== 1) zoomBy(factor, at);
  });
}

/**
 * The viewport, controlled or not, and the last one requested: gestures that arrive before React
 * renders build on the request, not on the view still shown. Each render starts from the shown view,
 * so a request the caller declined is dropped.
 */
function useRequestedViewport(options: CanvasViewOptions) {
  const [viewport, setShown] = useControllableState(
    options.viewport,
    options.defaultViewport ?? startViewport,
    options.onViewportChange,
  );
  const last = useRef(viewport);
  useLayoutEffect(() => {
    last.current = viewport;
  });
  const requested = useCallback(() => last.current, []);
  const setViewport = (next: CanvasViewport) => {
    last.current = next;
    setShown(next);
  };
  return { viewport, requested, setViewport };
}

/**
 * The canvas's pan and zoom, controlled or not. Without a viewport from the caller, the view fits
 * the content once the viewport element is first measured.
 */
export function useCanvasView(options: CanvasViewOptions): CanvasView {
  const { element, bounds } = options;
  const isGiven = options.viewport !== undefined || options.defaultViewport !== undefined;
  const { viewport, requested, setViewport } = useRequestedViewport(options);
  const size = useElementSize(element, { box: 'client' });
  const zoomTo = (zoom: number, at?: CanvasPoint) => {
    const point = at ?? { x: (size?.width ?? 0) / 2, y: (size?.height ?? 0) / 2 };
    const next = clamp(zoom, canvasZoomRange[0], canvasZoomRange[1]);
    setViewport(zoomCanvasViewport(requested(), { zoom: next, at: point }));
  };
  const zoomBy = (factor: number, at: CanvasPoint) => zoomTo(requested().zoom * factor, at);
  const panBy = (delta: CanvasPoint) => {
    const from = requested();
    setViewport({ ...from, x: from.x + delta.x, y: from.y + delta.y });
  };
  const fit = () => {
    if (!size || !bounds) return;
    const padded = {
      x: bounds.x - fitPadding,
      y: bounds.y - fitPadding,
      width: bounds.width + fitPadding * 2,
      height: bounds.height + fitPadding * 2,
    };
    const fitAbove = (foot: number) =>
      fitCanvasViewport({
        bounds: padded,
        size: { width: size.width, height: size.height - foot },
        zoomRange: [canvasZoomRange[0], 100],
      });
    const fitted = fitAbove(0);
    const foot = options.measureCoveredFoot?.(fitted) ?? 0;
    // A foot that takes most of a low view leaves too little to fit into: the whole view stays.
    setViewport(foot > 0 && foot < size.height / 2 ? fitAbove(foot) : fitted);
  };
  const reveal = (rect: CanvasRect) => {
    if (!size) return;
    const from = requested();
    const factor = from.zoom / 100;
    const x = revealAxis(
      from.x,
      [from.x + rect.x * factor, from.x + (rect.x + rect.width) * factor],
      size.width,
    );
    const y = revealAxis(
      from.y,
      [from.y + rect.y * factor, from.y + (rect.y + rect.height) * factor],
      size.height,
    );
    if (x !== from.x || y !== from.y) setViewport({ ...from, x, y });
  };
  const stepZoom = (direction: 1 | -1) => {
    const level = findNextZoomLevel(defaultZoomLevels, requested().zoom, direction);
    if (level !== undefined) zoomTo(level);
  };
  const toContentPoint = (clientX: number, clientY: number) =>
    toCanvasPoint(viewport, localPoint(element, clientX, clientY));
  const state = {
    viewport,
    setViewport,
    panBy,
    zoomBy,
    zoomTo,
    stepZoom,
    fit,
    reveal,
    size,
    toContentPoint,
  };
  useWheel(element, state);
  useViewPinch(element, state);
  const fitted = useRef(isGiven);
  const latestFit = useLatest(fit);
  useLayoutEffect(() => {
    // An unstyled viewport may measure empty before the host stylesheet loads; fit once it has room.
    if (fitted.current || !size || size.width === 0 || size.height === 0 || !bounds) return;
    fitted.current = true;
    latestFit.current();
  }, [size, bounds, latestFit]);
  return state;
}
