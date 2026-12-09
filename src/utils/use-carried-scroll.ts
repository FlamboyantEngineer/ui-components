'use client';

import { useLayoutEffect, useRef } from 'react';

interface ScrollOffset {
  top: number;
  left: number;
}

/** What a reader does to scroll on their own, which ends restoring an offset. */
const readerScrollEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** How many frames a fresh scroll area may take to grow its content to the offset. */
const RESTORE_FRAMES = 20;

const isAt = (element: HTMLElement, offset: ScrollOffset) =>
  Math.abs(element.scrollTop - offset.top) < 1 && Math.abs(element.scrollLeft - offset.left) < 1;

/**
 * Scrolls `element` to `offset`, again as its content grows (a virtual layout sizes its content
 * after measuring). Stops once it gets there, once the content stops growing for a frame (an
 * offset the shorter content cannot reach stays where the browser clamps it), after a few frames
 * in any case, or as soon as the reader or other code scrolls. Returns a function that stops.
 */
function restoreOffset(element: HTMLElement, offset: ScrollOffset): () => void {
  const view = element.ownerDocument.defaultView;
  let placed: ScrollOffset = offset;
  const attempt = () => {
    element.scrollTop = offset.top;
    element.scrollLeft = offset.left;
    placed = { top: element.scrollTop, left: element.scrollLeft };
    return isAt(element, offset);
  };
  if (attempt() || !view) return () => undefined;
  let frame = 0;
  let frames = 0;
  let height = element.scrollHeight;
  const observer = new MutationObserver(() => {
    if (attempt()) stop();
  });
  // A scroll to anywhere but where the restore placed the element was made by someone else.
  const onScroll = () => {
    if (!isAt(element, placed)) stop();
  };
  const stop = () => {
    observer.disconnect();
    view.cancelAnimationFrame(frame);
    element.removeEventListener('scroll', onScroll);
    for (const type of readerScrollEvents) element.removeEventListener(type, stop);
  };
  const tick = () => {
    frames += 1;
    const grown = element.scrollHeight !== height;
    height = element.scrollHeight;
    if (attempt() || !grown || frames >= RESTORE_FRAMES) stop();
    else frame = view.requestAnimationFrame(tick);
  };
  observer.observe(element, { childList: true, subtree: true });
  element.addEventListener('scroll', onScroll, { passive: true });
  for (const type of readerScrollEvents) element.addEventListener(type, stop, { passive: true });
  frame = view.requestAnimationFrame(tick);
  return stop;
}

/**
 * Keeps the scroll offset of a scrolling element that mounts afresh for another `mode` (virtualized
 * or not): the new element starts where the old one was. Returns the ref for the scrolling element.
 */
export function useCarriedScroll<E extends HTMLElement>(mode: string) {
  const elementRef = useRef<E>(null);
  const offset = useRef<ScrollOffset | null>(null);
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;
    const kept = offset.current;
    const stopRestoring = kept === null ? undefined : restoreOffset(element, kept);
    // A detached element reads no offset, so the offset is kept as it changes, not when it unmounts.
    const onScroll = () => {
      offset.current = { top: element.scrollTop, left: element.scrollLeft };
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      stopRestoring?.();
      element.removeEventListener('scroll', onScroll);
    };
  }, [mode]);
  return elementRef;
}
