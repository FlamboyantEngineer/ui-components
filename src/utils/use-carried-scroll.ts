'use client';

import { type RefObject, useLayoutEffect, useRef } from 'react';
import { findFirstIndex } from './find-first-index.js';
import { measureInScroller } from './scroll-geometry.js';
import type { RevealLayout } from './use-collection-handle.js';

interface ScrollOffset {
  top: number;
  left: number;
}

/** The first row in view and how far its top lies below the view's, negative once scrolled past. */
interface RowAnchor {
  key: string;
  offset: number;
}

/** Where a scroll area was: its offset, and the row that stood at its top. */
interface ScrollPlace extends ScrollOffset {
  anchor: RowAnchor | null;
}

/** What a reader does to scroll on their own, which ends restoring an offset. */
const readerScrollEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Presses inside a scroll area, which may change its mode before its last scroll is reported. */
const pressEvents = ['keydown', 'pointerdown'] as const;

/** How many frames a fresh scroll area may take to grow its content to the offset. */
const RESTORE_FRAMES = 20;

/** How many frames in a row the content stays put before a restore is done. */
const SETTLED_FRAMES = 2;

/** Above this many rows every row is drawn, in order, so the first in view is found by halving. */
const SCANNED_ROWS = 200;

const gridSelector = '[role="grid"], [role="treegrid"]';

const isAt = (element: HTMLElement, offset: ScrollOffset) =>
  Math.abs(element.scrollTop - offset.top) < 1 && Math.abs(element.scrollLeft - offset.left) < 1;

/** The index of the first row whose bottom lies below `top`, of rows in document order. */
function findFirstBelow(rows: ArrayLike<Element>, top: number): number {
  return findFirstIndex(
    rows.length,
    (at) => (rows[at]?.getBoundingClientRect().bottom ?? top) > top + 1,
  );
}

/** The scroller's own rows, not those of a collection drawn inside a row, from the first in view. */
function readAnchor(scroller: HTMLElement): RowAnchor | null {
  const { top } = scroller.getBoundingClientRect();
  const grid = scroller.matches(gridSelector) ? scroller : scroller.querySelector(gridSelector);
  const rows = scroller.querySelectorAll('[role="row"][data-key]');
  const from = rows.length > SCANNED_ROWS ? findFirstBelow(rows, top) : 0;
  let first: { key: string; row: Element; top: number } | null = null;
  for (let index = from; index < Math.min(rows.length, from + SCANNED_ROWS); index += 1) {
    const row = rows[index];
    const key = row?.getAttribute('data-key');
    if (!row || !key || row.parentElement?.closest(gridSelector) !== grid) continue;
    const box = row.getBoundingClientRect();
    // A virtualizer keeps the focused row in the document wherever the reader scrolls.
    if (box.bottom > top + 1 && (!first || box.top < first.top)) first = { key, row, top: box.top };
  }
  if (!first) return null;
  return {
    key: first.key,
    offset: measureInScroller(first.row, scroller).top - scroller.scrollTop,
  };
}

/** The scroll offset that puts the anchor row where it was, or the old offset without its row. */
function resolveOffset(
  scroller: HTMLElement,
  { anchor, top, left }: ScrollPlace,
  layout: RevealLayout | null,
): ScrollOffset {
  if (!anchor) return { top, left };
  const row = scroller.querySelector(`[role="row"][data-key="${CSS.escape(anchor.key)}"]`);
  const rowTop = row
    ? measureInScroller(row, scroller).top
    : layout?.getLayoutInfo(anchor.key)?.rect.y;
  return { top: rowTop === undefined ? top : Math.max(0, rowTop - anchor.offset), left };
}

/**
 * Scrolls `element` to where the reader was, again as its content grows (a virtual layout sizes its
 * content after measuring) and as the rows above are measured. Stops once the content stays put for
 * two frames (an offset the shorter content cannot reach stays where the browser clamps it), after
 * a few frames in any case, or as soon as the reader or other code scrolls. Returns a function that
 * stops.
 */
function restorePlace(
  element: HTMLElement,
  place: ScrollPlace,
  getLayout: () => RevealLayout | null,
): () => void {
  const view = element.ownerDocument.defaultView;
  let placed: ScrollOffset = place;
  const attempt = () => {
    const target = resolveOffset(element, place, getLayout());
    if (!isAt(element, target)) {
      element.scrollTop = target.top;
      element.scrollLeft = target.left;
    }
    placed = { top: element.scrollTop, left: element.scrollLeft };
    return isAt(element, target);
  };
  if ((attempt() && !place.anchor) || !view) return () => undefined;
  let frame = 0;
  let frames = 0;
  let settled = 0;
  let height = element.scrollHeight;
  const observer = new MutationObserver(attempt);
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
    const before = placed;
    attempt();
    settled = element.scrollHeight === height && isAt(element, before) ? settled + 1 : 0;
    height = element.scrollHeight;
    frames += 1;
    if (settled >= SETTLED_FRAMES || frames >= RESTORE_FRAMES) stop();
    else frame = view.requestAnimationFrame(tick);
  };
  observer.observe(element, { childList: true, subtree: true });
  element.addEventListener('scroll', onScroll, { passive: true });
  for (const type of readerScrollEvents) element.addEventListener(type, stop, { passive: true });
  frame = view.requestAnimationFrame(tick);
  return stop;
}

/**
 * Keeps the reader's place in a scrolling element that mounts afresh for another `mode`
 * (virtualized or not): the row at the top of the old one's view stands there in the new one, where
 * the rows above it may take other heights. `layoutRef` holds the layout that places the rows a
 * virtualized collection has not drawn. Returns the ref for the scrolling element.
 */
export function useCarriedScroll<E extends HTMLElement>(
  mode: string,
  layoutRef?: RefObject<RevealLayout | null>,
) {
  const elementRef = useRef<E>(null);
  const place = useRef<ScrollPlace | null>(null);
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;
    const kept = place.current;
    const stopRestoring =
      kept === null ? undefined : restorePlace(element, kept, () => layoutRef?.current ?? null);
    // A detached element reads no offset, so the place is kept as it changes, not when it unmounts.
    const onScroll = () => {
      const { scrollTop: top, scrollLeft: left } = element;
      place.current = { top, left, anchor: top > 0 ? readAnchor(element) : null };
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    // The browser reports a scroll at its next frame, so focusing a control that scrolls into view
    // and pressing it at once (Load more, which changes the mode) leaves no scroll event before
    // the change: a press reads the place too.
    for (const type of pressEvents) element.addEventListener(type, onScroll, true);
    return () => {
      stopRestoring?.();
      element.removeEventListener('scroll', onScroll);
      for (const type of pressEvents) element.removeEventListener(type, onScroll, true);
    };
  }, [mode, layoutRef]);
  return elementRef;
}
