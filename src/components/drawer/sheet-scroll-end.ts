'use client';

import { type RefObject, useEffect } from 'react';
import { getOwnerWindow } from '../../utils/owner-window.js';

/** How long the sheet's scroller rests before its scroll counts as ended. */
const SCROLL_IDLE_MS = 150;

/**
 * Supplies `scrollend` on the sheet's scroller in a browser without the event (Safari before 26.2).
 * React Aria's sheet finishes entering and leaving on it, as `useSheetDeparture` does, and has no
 * other way out: the drawer would never take focus nor hide the page behind it.
 */
export function useSheetScrollEnd(overlayRef: RefObject<HTMLElement | null>): void {
  // Not a layout effect: this runs in the overlay's content, before the overlay's ref is attached.
  useEffect(() => {
    const scroller = overlayRef.current?.querySelector('[data-sheet-scroll]');
    if (!scroller) return undefined;
    const view = getOwnerWindow(scroller);
    // Read as a property: the type declares the event in every browser.
    if (Reflect.has(view, 'onscrollend')) return undefined;
    let timer: number | undefined;
    let frame = 0;
    const cancel = () => {
      view.clearTimeout(timer);
      view.cancelAnimationFrame(frame);
    };
    const end = () => scroller.dispatchEvent(new view.Event('scrollend'));
    const onScroll = () => {
      cancel();
      // A frame more: a page too busy to draw has not come to rest, and its next frame scrolls first.
      timer = view.setTimeout(() => {
        frame = view.requestAnimationFrame(end);
      }, SCROLL_IDLE_MS);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancel();
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [overlayRef]);
}
