import { clamp } from './clamp.js';

export interface CanvasPoint {
  x: number;
  y: number;
}

/** A box in canvas coordinates: its top left corner and its size. */
export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The part of the canvas in view: the pan offset in screen pixels and the zoom in percent. */
export interface CanvasViewport {
  x: number;
  y: number;
  /** `100` draws one canvas pixel per screen pixel. */
  zoom: number;
}

/**
 * The viewport that shows all of `bounds` centred in a view of `size`, zoomed as far as fits
 * between `minZoom` and `maxZoom`.
 */
export function fitCanvasViewport(options: {
  bounds: CanvasRect;
  size: { width: number; height: number };
  zoomRange: readonly [number, number];
}): CanvasViewport {
  const { bounds, size, zoomRange } = options;
  const scale = Math.min(
    size.width / Math.max(1, bounds.width),
    size.height / Math.max(1, bounds.height),
  );
  const zoom = clamp(scale * 100, zoomRange[0], zoomRange[1]);
  const factor = zoom / 100;
  return {
    x: (size.width - bounds.width * factor) / 2 - bounds.x * factor,
    y: (size.height - bounds.height * factor) / 2 - bounds.y * factor,
    zoom,
  };
}

/** The viewport at `zoom` that keeps the canvas point under the screen point `at` in place. */
export function zoomCanvasViewport(
  viewport: CanvasViewport,
  { zoom, at }: { zoom: number; at: CanvasPoint },
): CanvasViewport {
  const ratio = zoom / viewport.zoom;
  return { x: at.x - (at.x - viewport.x) * ratio, y: at.y - (at.y - viewport.y) * ratio, zoom };
}

/** The canvas point under a screen point of the viewport element. */
export function toCanvasPoint(viewport: CanvasViewport, point: CanvasPoint): CanvasPoint {
  const factor = viewport.zoom / 100;
  return { x: (point.x - viewport.x) / factor, y: (point.y - viewport.y) / factor };
}
