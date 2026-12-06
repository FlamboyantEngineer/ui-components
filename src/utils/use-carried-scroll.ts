'use client';

import { useLayoutEffect, useRef } from 'react';

interface ScrollOffset {
  top: number;
  left: number;
}

/** What a reader does to scroll on their own, which ends restoring an offset. */
const readerScrollEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Scrolls `element` to `offset`, again as its content grows (a virtual layout sizes its content
 * after measuring), until it gets there or the reader scrolls. Returns a function that stops.
 */
function restoreOffset(element: HTMLElement, offset: ScrollOffset): () => void {
  const attempt = () => {
    element.scrollTop = offset.top;
    element.scrollLeft = offset.left;
    return (
      Math.abs(element.scrollTop - offset.top) < 1 && Math.abs(element.scrollLeft - offset.left) < 1
    );
  };
  if (attempt()) return () => undefined;
  const observer = new MutationObserver(() => {
    if (attempt()) stop();
  });
  const stop = () => {
    observer.disconnect();
    for (const type of readerScrollEvents) element.removeEventListener(type, stop);
  };
  observer.observe(element, { childList: true, subtree: true, attributes: true });
  for (const type of readerScrollEvents) element.addEventListener(type, stop, { passive: true });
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
