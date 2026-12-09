'use client';

import { type RefObject, useEffect } from 'react';
import type { Orientation } from '../../core/props.js';
import { clamp } from '../../utils/clamp.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { useLatest } from '../../utils/use-latest.js';
import { THUMB_ARROW_STEP } from './scroll-region-defaults.js';

/** What a thumb's keys and drags need to read and move its viewport. */
export interface ThumbScroll {
  orientation: Orientation;
  viewport: RefObject<HTMLElement | null>;
  /** Visible length of the viewport, for Page Up and Page Down. */
  page: number;
  /** Largest scroll position. */
  max: number;
  /** The viewport is right to left, so horizontal positions run from 0 down to `-max`. */
  rtl: boolean;
  /** Called after the thumb scrolled the viewport. */
  onScrolled: () => void;
}

const arrowKeys = new Map<string, { orientation: Orientation; step: number }>([
  ['ArrowUp', { orientation: 'vertical', step: -THUMB_ARROW_STEP }],
  ['ArrowDown', { orientation: 'vertical', step: THUMB_ARROW_STEP }],
  ['ArrowLeft', { orientation: 'horizontal', step: -THUMB_ARROW_STEP }],
  ['ArrowRight', { orientation: 'horizontal', step: THUMB_ARROW_STEP }],
]);

/**
 * The scroll position, counted from the left, a key moves to from `current`, or null for a key the
 * thumb leaves alone. Home, End, Page Up and Page Down move along the inline direction, so in a
 * right-to-left region the horizontal thumb's Home and Page Up go right; the arrows keep their
 * physical direction.
 */
function resolveThumbKey(key: string, current: number, thumb: ThumbScroll): number | null {
  const isMirrored = thumb.orientation === 'horizontal' && thumb.rtl;
  const page = isMirrored ? -thumb.page : thumb.page;
  if (key === 'Home') return isMirrored ? thumb.max : 0;
  if (key === 'End') return isMirrored ? 0 : thumb.max;
  if (key === 'PageUp') return current - page;
  if (key === 'PageDown') return current + page;
  const arrow = arrowKeys.get(key);
  return arrow?.orientation === thumb.orientation ? current + arrow.step : null;
}

/** The thumb's live position, which may be ahead of the last measurement between frames. */
export function readScrollPosition({ viewport, orientation, rtl, max }: ThumbScroll): number {
  const element = viewport.current;
  if (!element) return 0;
  if (orientation === 'vertical') return element.scrollTop;
  return rtl ? element.scrollLeft + max : element.scrollLeft;
}

export function scrollViewportTo(thumb: ThumbScroll, value: number): void {
  const element = thumb.viewport.current;
  if (!element) return;
  if (thumb.orientation === 'vertical') element.scrollTop = value;
  else element.scrollLeft = thumb.rtl ? value - thumb.max : value;
  thumb.onScrolled();
}

/**
 * Scrolls the viewport from the focused thumb's keys. The keys are read in the window's capture
 * phase, before any ancestor sees them, so a thumb inside a collection row scrolls rather than
 * moving the row focus that the collection's own capture handlers would take the keys for.
 */
export function useThumbKeys(thumb: RefObject<HTMLElement | null>, scroll: ThumbScroll): void {
  const latest = useLatest(scroll);
  useEffect(() => {
    const element = thumb.current;
    const view = element?.ownerDocument.defaultView;
    if (!element || !view) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.composedPath()[0] !== element || !isFreeEditKey(event)) return;
      const current = latest.current;
      const next = resolveThumbKey(
        event.key,
        clamp(readScrollPosition(current), 0, current.max),
        current,
      );
      if (next === null) return;
      event.preventDefault();
      event.stopPropagation();
      scrollViewportTo(current, clamp(next, 0, current.max));
    };
    view.addEventListener('keydown', onKeyDown, true);
    return () => view.removeEventListener('keydown', onKeyDown, true);
  }, [thumb, latest]);
}
