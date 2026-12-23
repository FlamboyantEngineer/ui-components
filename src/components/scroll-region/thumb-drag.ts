'use client';

import type { PointerEvent } from 'react';
import { clamp } from '../../utils/clamp.js';
import { measureScale } from '../../utils/element-scale.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import { MIN_THUMB_SIZE } from './scroll-region-defaults.js';
import { readScrollPosition, scrollViewportTo, type ThumbScroll } from './thumb-keys.js';

/**
 * Where a thumb sits on its track, in track pixels: as long as the visible share of the content, at
 * least `MIN_THUMB_SIZE`, and as far along its `travel` as the viewport is scrolled. While the
 * content fits it fills the track.
 */
export function resolveThumb({
  track,
  page,
  max,
  value,
}: Pick<ThumbScroll, 'page' | 'max'> & { track: number; value: number }) {
  if (max <= 0) return { size: track, travel: 0, offset: 0 };
  const size = Math.min(track, Math.max(MIN_THUMB_SIZE, (track * page) / (max + page)));
  const travel = track - size;
  return { size, travel, offset: (clamp(value, 0, max) / max) * travel };
}

/** The scroll position one visible length before or after the current one. */
export function resolvePagePosition(thumb: ThumbScroll, isBefore: boolean): number {
  const current = clamp(readScrollPosition(thumb), 0, thumb.max);
  return clamp(current + (isBefore ? -thumb.page : thumb.page), 0, thumb.max);
}

interface ThumbDrag {
  start: number;
  value: number;
  /** Client pixels per track pixel along the thumb's axis, under any ancestor scaling. */
  scale: number;
}

/**
 * Pointer dragging with capture: the viewport scrolls in proportion to the thumb's travel. The
 * thumb takes focus on the press only when asked.
 */
export function useThumbDrag(
  thumb: ThumbScroll,
  travel: number,
  { takesFocus }: { takesFocus: boolean },
) {
  const vertical = thumb.orientation === 'vertical';
  const coordinate = (event: PointerEvent) => (vertical ? event.clientY : event.clientX);
  return usePointerDrag<HTMLDivElement, ThumbDrag>({
    onStart: (event) => {
      event.preventDefault();
      if (takesFocus) event.currentTarget.focus({ preventScroll: true });
      const track = measureScale(event.currentTarget.parentElement ?? event.currentTarget);
      return {
        start: coordinate(event),
        value: clamp(readScrollPosition(thumb), 0, thumb.max),
        scale: vertical ? track.y : track.x,
      };
    },
    onMove: (event, active) => {
      if (travel <= 0) return;
      const delta = (coordinate(event) - active.start) / active.scale;
      scrollViewportTo(thumb, clamp(active.value + (delta / travel) * thumb.max, 0, thumb.max));
    },
  });
}
