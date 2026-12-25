'use client';

import { type RefObject, useEffect } from 'react';
import { measureScale, toLocalPoint } from '../../utils/element-scale.js';
import { useLatest } from '../../utils/use-latest.js';
import type { PdfEngine } from './pdf-engine.js';
import { resolveZoomPercent } from './pdf-zoom.js';
import type { PdfZoomState } from './use-pdf-zoom.js';

interface UsePinchZoomOptions {
  /** The engine of the open document, whose touch manager tells pinches from drags. */
  engine: Pick<PdfEngine, 'TouchManager'> | null;
  scrollerRef: RefObject<HTMLElement | null>;
  /** The page column, scaled as a whole while the fingers move. */
  pagesRef: RefObject<HTMLElement | null>;
  zoom: Pick<PdfZoomState, 'percent' | 'setZoom'> & Partial<Pick<PdfZoomState, 'levels'>>;
}

/**
 * Two fingers pinching over the pages scale the page column with them, about the point between
 * them, and the zoom they reached applies when they lift; two fingers dragging scroll the pages, and
 * one finger keeps the browser's own scrolling. The pages are drawn again only once, at the end,
 * so the element under a finger stays in place for the whole gesture.
 */
export function usePinchZoom({ engine, scrollerRef, pagesRef, zoom }: UsePinchZoomOptions): void {
  const latest = useLatest(zoom);
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!engine || !scroller) return undefined;
    const controller = new AbortController();
    let target: number | null = null;
    let activeColumn: HTMLElement | null = null;
    const clear = () => {
      target = null;
      if (!activeColumn) return;
      activeColumn.style.transform = '';
      activeColumn.style.transformOrigin = '';
      activeColumn = null;
    };
    const manager = new engine.TouchManager({
      container: scroller,
      signal: controller.signal,
      onPinching(origin, previousDistance, distance) {
        const column = pagesRef.current;
        if (controller.signal.aborted || previousDistance <= 0 || !column) return;
        if (column !== activeColumn) {
          clear();
          activeColumn = column;
        }
        const { percent } = latest.current;
        if (target === null) {
          const from = toLocalPoint(column, { x: origin[0] ?? 0, y: origin[1] ?? 0 });
          column.style.transformOrigin = `${from.x}px ${from.y}px`;
        }
        const reached = (target ?? percent) * (distance / previousDistance);
        target = resolveZoomPercent({
          zoom: reached,
          page: null,
          available: null,
          zoomLevels: latest.current.levels,
        });
        column.style.transform = `scale(${target / percent})`;
      },
      onPinchEnd() {
        if (controller.signal.aborted) return;
        const reached = target;
        clear();
        if (reached !== null) latest.current.setZoom(reached);
      },
      onPanning(deltaX, deltaY) {
        if (controller.signal.aborted) return;
        // The fingers move in viewport pixels, the scroll in the scroller's own.
        const scale = measureScale(scroller);
        scroller.scrollLeft -= deltaX / scale.x;
        scroller.scrollTop -= deltaY / scale.y;
      },
    });
    return () => {
      controller.abort();
      clear();
      manager.destroy();
    };
  }, [engine, latest, pagesRef, scrollerRef]);
}
