'use client';

import { type RefObject, useEffect } from 'react';
import { isZoomWheel } from '../../utils/use-wheel-steps.js';
import { canScrollStep, toWheelPixels } from '../../utils/wheel-scroll.js';

interface ThumbWheelOptions {
  /** The viewport the thumb scrolls. */
  viewport: RefObject<HTMLElement | null>;
  /** Visible length of the viewport, for wheel deltas given in pages. */
  page: number;
  /** The viewport is right to left. */
  rtl: boolean;
}

/**
 * The wheel over a thumb scrolls its viewport. React's wheel listeners are passive, so a native one
 * keeps the page from scrolling too while the viewport can still move that way; at the viewport's
 * edge the wheel scrolls the page, as a native scrollbar's does. A zoom gesture is left alone, to the
 * browser and the page's own handlers.
 */
export function useThumbWheel(
  thumb: RefObject<HTMLElement | null>,
  { viewport, page, rtl }: ThumbWheelOptions,
): void {
  useEffect(() => {
    const element = thumb.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (isZoomWheel(event)) return;
      const scroller = viewport.current;
      event.stopPropagation();
      if (!scroller) return;
      const step = toWheelPixels(event, { width: page, height: page });
      if (canScrollStep(scroller, step, { rtl })) event.preventDefault();
      scroller.scrollBy({ left: step.x, top: step.y });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [thumb, viewport, page, rtl]);
}
