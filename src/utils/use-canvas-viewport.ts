'use client';

import { type KeyboardEvent, type PointerEventHandler, type RefCallback, useState } from 'react';
import type { CanvasPoint } from './canvas-viewport.js';
import { measureScale } from './element-scale.js';
import { isInteractiveTarget } from './is-interactive-target.js';
import { type CanvasView, type CanvasViewOptions, useCanvasView } from './use-canvas-view.js';
import { usePointerDrag } from './use-pointer-drag.js';
import { toZoomStep } from './zoom-levels.js';

export interface CanvasViewportOptions extends Omit<CanvasViewOptions, 'element'> {
  /** Mouse button for drag panning, primary (0, the default) or middle (1). */
  panButton?: 0 | 1 | undefined;
}

export interface CanvasViewportState extends CanvasView {
  /** Spread on a labelled HTML viewport around the drawing. The host sizes and clips it. */
  viewportProps: {
    ref: RefCallback<HTMLElement>;
    role: 'group';
    tabIndex: 0;
    style: { touchAction: 'none' };
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
    onPointerDown: PointerEventHandler<HTMLElement>;
    onPointerMove: PointerEventHandler<HTMLElement>;
    onPointerUp: PointerEventHandler<HTMLElement>;
    onPointerCancel: PointerEventHandler<HTMLElement>;
    onLostPointerCapture: PointerEventHandler<HTMLElement>;
  };
}

const arrowPan = new Map<string, CanvasPoint>([
  ['ArrowLeft', { x: 32, y: 0 }],
  ['ArrowRight', { x: -32, y: 0 }],
  ['ArrowUp', { x: 0, y: 32 }],
  ['ArrowDown', { x: 0, y: -32 }],
]);

function handleKey(view: CanvasView, event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.target !== event.currentTarget) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const delta = arrowPan.get(event.key);
  const zoomStep = toZoomStep(event);
  if (delta) view.panBy(delta);
  else if (zoomStep) view.stepZoom(zoomStep);
  else if (event.key === '0') view.zoomTo(100);
  else if (event.key === 'Home') view.fit();
  else return;
  event.preventDefault();
}

/**
 * A host-rendered drawing using the same transform, wheel and sizing as DiagramCanvas.
 * Give the viewport a name. Keep its touch-action style for touch panning. Apply the returned
 * translation in layout pixels and scale by zoom / 100 from the drawing's top left.
 */
export function useCanvasViewport({
  panButton = 0,
  ...options
}: CanvasViewportOptions = {}): CanvasViewportState {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const view = useCanvasView({ ...options, element });
  const pointer = usePointerDrag<HTMLElement, { x: number; y: number; scale: CanvasPoint }>({
    mouseButton: panButton,
    resetKey: panButton,
    onStart(event) {
      if (event.defaultPrevented || isInteractiveTarget(event.target, event.currentTarget))
        return null;
      // Stop middle-button autoscroll and native image dragging.
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      return { x: event.clientX, y: event.clientY, scale: measureScale(event.currentTarget) };
    },
    onMove(event, previous) {
      view.panBy({
        x: (event.clientX - previous.x) / previous.scale.x,
        y: (event.clientY - previous.y) / previous.scale.y,
      });
      previous.x = event.clientX;
      previous.y = event.clientY;
    },
  });
  return {
    ...view,
    viewportProps: {
      ref: setElement,
      role: 'group',
      tabIndex: 0,
      style: { touchAction: 'none' },
      onKeyDown: (event) => handleKey(view, event),
      ...pointer,
    },
  };
}
