'use client';

import { useState } from 'react';
import type { SelectionMode } from '../../core/props.js';
import { toCanvasPoint } from '../../utils/canvas-viewport.js';
import { type ElementScale, measureScale } from '../../utils/element-scale.js';
import { useLatest } from '../../utils/use-latest.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import { dragThreshold, isRectOverlap, resolveNodeRect } from './diagram-model.js';
import type { DiagramRect } from './edge-route.js';
import type { DiagramController } from './use-diagram-controller.js';

interface BackgroundStart {
  x: number;
  y: number;
  left: number;
  top: number;
  /** The pointer at the last pan: each move pans by its own travel, so a zoom in between stays. */
  lastX: number;
  lastY: number;
  /** Viewport pixels per canvas pixel, so pan and marquee follow the pointer at any scale. */
  scale: ElementScale;
  mode: 'pan' | 'marquee';
  isMoved: boolean;
  /** The marquee of the last move, in the viewport's pixels; React may not have drawn it yet. */
  rect: DiagramRect | null;
}

function spanRect(a: { x: number; y: number }, b: { x: number; y: number }): DiagramRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

/**
 * Pointer drags on the canvas background: a drag pans the view, a Shift drag draws a marquee that
 * selects the nodes it touches, and a press that does not move clears the selection and gives up a
 * connection in progress.
 */
export function useBackgroundPointer(controller: DiagramController, selectionMode: SelectionMode) {
  const [marquee, setMarquee] = useState<DiagramRect | null>(null);
  const { view, selection, connect } = controller;
  // A release can arrive before React has drawn the last move, so it reads the latest values.
  const latest = useLatest({ viewport: view.viewport, nodes: controller.nodes });
  const selectWithin = (rect: DiagramRect) => {
    const { viewport, nodes } = latest.current;
    const from = toCanvasPoint(viewport, rect);
    const to = toCanvasPoint(viewport, { x: rect.x + rect.width, y: rect.y + rect.height });
    const area = spanRect(from, to);
    selection.replace(
      nodes.filter((node) => isRectOverlap(resolveNodeRect(node), area)).map((node) => node.id),
    );
  };
  const pointerProps = usePointerDrag<HTMLElement, BackgroundStart>({
    cancelsOnEscape: (active) => active.isMoved,
    onCancel: () => setMarquee(null),
    onStart: (event) => {
      const viewport = event.currentTarget;
      const box = viewport.getBoundingClientRect();
      const scale = measureScale(viewport);
      return {
        x: event.clientX,
        y: event.clientY,
        // The absolute marquee and the drawing start just inside the scaled border.
        left: box.left + viewport.clientLeft * scale.x,
        top: box.top + viewport.clientTop * scale.y,
        scale,
        lastX: event.clientX,
        lastY: event.clientY,
        mode: event.shiftKey && selectionMode === 'multiple' ? 'marquee' : 'pan',
        isMoved: false,
        rect: null,
      };
    },
    onMove: (event, active) => {
      const { scale } = active;
      const delta = {
        x: (event.clientX - active.x) / scale.x,
        y: (event.clientY - active.y) / scale.y,
      };
      if (!active.isMoved && Math.hypot(delta.x, delta.y) < dragThreshold) return;
      active.isMoved = true;
      if (active.mode === 'pan') {
        view.panBy({
          x: (event.clientX - active.lastX) / scale.x,
          y: (event.clientY - active.lastY) / scale.y,
        });
        active.lastX = event.clientX;
        active.lastY = event.clientY;
        return;
      }
      const local = (x: number, y: number) => ({
        x: (x - active.left) / scale.x,
        y: (y - active.top) / scale.y,
      });
      active.rect = spanRect(local(active.x, active.y), local(event.clientX, event.clientY));
      setMarquee(active.rect);
    },
    onEnd: (_event, active, isCancelled) => {
      if (!isCancelled) {
        if (!active.isMoved) {
          connect.cancel();
          selection.replace([]);
        } else if (active.rect) selectWithin(active.rect);
      }
      setMarquee(null);
    },
  });
  return {
    marquee,
    pointerProps,
  };
}
