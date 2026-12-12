'use client';

import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useLatest } from './use-latest.js';
import { createWheelStepCounter, isZoomWheel } from './use-wheel-steps.js';
import { toWheelPixels } from './wheel-scroll.js';

interface ZoomViewportOptions {
  /** The scrolling viewport, which takes the wheel. */
  viewportRef: RefObject<HTMLElement | null>;
  zoom: number;
  /**
   * Steps the zoom one level in (`1`) or out (`-1`) from the wheel and returns the zoom requested,
   * or `undefined` when there is no level that way. Left out, the wheel is the browser's.
   */
  onStep: ((direction: 1 | -1) => number | undefined) | undefined;
  /** The content is ready: until then the wheel is kept from the page but steps nothing. */
  isReady: boolean;
}

/** Where the pointer was when the wheel asked for `zoom`: in the viewport and in the canvas. */
interface WheelAnchor {
  zoom: number;
  clientX: number;
  clientY: number;
  /** The pointer's place across the canvas, from 0 at its start to 1 at its end. */
  x: number;
  y: number;
}

const fractionAcross = (offset: number, size: number) => (size > 0 ? offset / size : 0.5);

function anchorAt(
  canvas: HTMLElement,
  event: Pick<WheelEvent, 'clientX' | 'clientY'>,
  zoom: number,
): WheelAnchor {
  const box = canvas.getBoundingClientRect();
  return {
    zoom,
    clientX: event.clientX,
    clientY: event.clientY,
    x: fractionAcross(event.clientX - box.left, box.width),
    y: fractionAcross(event.clientY - box.top, box.height),
  };
}

/** Scrolls the viewport so the anchored point of the canvas is under the pointer again. */
function restoreAnchor(viewport: HTMLElement, canvas: HTMLElement, anchor: WheelAnchor) {
  const box = canvas.getBoundingClientRect();
  viewport.scrollLeft += box.left + anchor.x * box.width - anchor.clientX;
  viewport.scrollTop += box.top + anchor.y * box.height - anchor.clientY;
}

function centreOf(viewport: HTMLElement) {
  const view = viewport.getBoundingClientRect();
  return {
    clientX: view.left + viewport.clientLeft + viewport.clientWidth / 2,
    clientY: view.top + viewport.clientTop + viewport.clientHeight / 2,
  };
}

/**
 * A zoomable viewport around a canvas, shared by the library's zoomable images. Each new zoom keeps
 * the point at the viewport's centre in place, and a zoom the wheel asked for keeps the point under
 * the pointer instead. With `onStep`, the wheel over the viewport, and a touchpad pinch (which
 * arrives as the wheel with Ctrl), steps the zoom: one mouse notch is one level, and smaller
 * touchpad deltas add up to one. Neither the viewport nor the page scrolls or zooms meanwhile; a
 * mostly sideways wheel without Ctrl still pans.
 */
export function useZoomViewport({ viewportRef, zoom, onStep, isReady }: ZoomViewportOptions) {
  const anchor = useRef<WheelAnchor | null>(null);
  const refresh = useRef<WheelAnchor | null>(null);
  const canvasRef = useRef<HTMLElement | null>(null);
  const previous = useRef<{ canvas: HTMLElement; centre: WheelAnchor } | null>(null);
  // React detaches the old ref before changing this element's size. Read the centre then:
  // shrinking can clamp scrolling, and the last pan may not have sent a scroll event yet.
  const attachCanvas = useCallback(
    (canvas: HTMLElement | null) => {
      canvasRef.current = canvas;
      if (!canvas) return undefined;
      return () => {
        const viewport = viewportRef.current;
        if (viewport)
          previous.current = { canvas, centre: anchorAt(canvas, centreOf(viewport), zoom) };
        canvasRef.current = null;
      };
    },
    [viewportRef, zoom],
  );
  const latest = useLatest({ zoom, onStep, isReady });
  const isEnabled = onStep !== undefined;
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !isEnabled) return undefined;
    const count = createWheelStepCounter();
    // React registers wheel listeners as passive, so only a native listener can prevent the
    // browser's own scrolling and page zoom.
    const onWheel = (event: WheelEvent) => {
      const pixels = toWheelPixels(event, { width: viewport.clientWidth, height: 400 });
      const isPinch = isZoomWheel(event);
      if (!isPinch && Math.abs(pixels.y) <= Math.abs(pixels.x)) return;
      event.preventDefault();
      const { isReady: ready, onStep: step, zoom: current } = latest.current;
      if (!ready || !step || pixels.y === 0) return;
      const direction = count(pixels.y, event.deltaMode);
      if (direction === null) return;
      const canvas = canvasRef.current;
      const target = step(direction);
      anchor.current =
        canvas && target !== undefined && target !== current
          ? anchorAt(canvas, event, target)
          : null;
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [viewportRef, isEnabled, latest]);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    const before = previous.current;
    previous.current = null;
    if (!viewport || !canvas) return;
    if (isReady && refresh.current) {
      restoreAnchor(viewport, canvas, { ...refresh.current, ...centreOf(viewport) });
      refresh.current = null;
    } else if (before?.canvas === canvas && before.centre.zoom !== zoom) {
      const pending = anchor.current;
      restoreAnchor(
        viewport,
        canvas,
        pending?.zoom === zoom ? pending : { ...before.centre, ...centreOf(viewport) },
      );
    }
    if (before) anchor.current = null;
  });
  // A failed refresh may remove the canvas. Keep the original centre through every retry.
  const saveCentre = () => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    if (viewport && canvas) refresh.current ??= anchorAt(canvas, centreOf(viewport), zoom);
  };
  return { canvasRef: attachCanvas, saveCentre };
}
