'use client';

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { useLatest } from '../../utils/use-latest.js';
import type { SharedViewportObserver } from './use-shared-viewport-observer.js';

/** How far the content reaches past each edge of the viewport, in whole pixels. */
export interface ScrollEdges {
  /** Scrolled past the top. */
  yStart: number;
  /** Left below the bottom. */
  yEnd: number;
  /** Scrolled past the inline start (the left edge, or the right edge right to left). */
  xStart: number;
  /** Left beyond the inline end. */
  xEnd: number;
}

interface ScrollEdgesOptions {
  /** Measure at all; a region that scrolls on no axis has no edges. */
  enabled: boolean;
  /** Keep the viewport at the bottom while the reader is there. */
  stickToBottom: boolean;
  /** Called when scrolling reaches the top. */
  onTopReached?: (() => void) | undefined;
  /** Called when scrolling reaches the bottom. */
  onBottomReached?: (() => void) | undefined;
}

const noEdges: ScrollEdges = { yStart: 0, yEnd: 0, xStart: 0, xEnd: 0 };

const edgeDistance = (value: number) => Math.max(0, Math.round(value));

/**
 * The farthest edge distance a region publishes. A stylesheet reads only how near an edge is (the
 * reference sheet up to 8 pixels), so beyond this the region stops rendering on each scroll.
 */
const SCROLL_EDGE_DISTANCE_CAP = 64;

const capEdges = (edges: ScrollEdges): ScrollEdges => ({
  yStart: Math.min(SCROLL_EDGE_DISTANCE_CAP, edges.yStart),
  yEnd: Math.min(SCROLL_EDGE_DISTANCE_CAP, edges.yEnd),
  xStart: Math.min(SCROLL_EDGE_DISTANCE_CAP, edges.xStart),
  xEnd: Math.min(SCROLL_EDGE_DISTANCE_CAP, edges.xEnd),
});

/** The distances from the viewport's edges to the content's, in whole pixels. */
export function readScrollEdges(element: HTMLElement): ScrollEdges {
  const rtl = element.ownerDocument.defaultView?.getComputedStyle(element).direction === 'rtl';
  const rangeX = Math.max(0, element.scrollWidth - element.clientWidth);
  // Right-to-left positions run from 0 down to the negative range; measure from the left.
  const fromLeft = rtl ? rangeX + element.scrollLeft : element.scrollLeft;
  const toRight = rangeX - fromLeft;
  return {
    yStart: edgeDistance(element.scrollTop),
    yEnd: edgeDistance(element.scrollHeight - element.clientHeight - element.scrollTop),
    xStart: edgeDistance(rtl ? toRight : fromLeft),
    xEnd: edgeDistance(rtl ? fromLeft : toRight),
  };
}

/** Calls the edge callbacks for the edges a scroll from `before` to `next` reached. */
function reportEdgesReached(
  before: ScrollEdges,
  next: ScrollEdges,
  { onTopReached, onBottomReached }: Pick<ScrollEdgesOptions, 'onTopReached' | 'onBottomReached'>,
) {
  if (before.yStart > 0 && next.yStart === 0) onTopReached?.();
  if (before.yEnd > 0 && next.yEnd === 0) onBottomReached?.();
}

/**
 * Whether the browser draws `element`: not while an ancestor hides its content, as a collapsed
 * panel does. Where the browser cannot tell, the element counts as drawn.
 */
function isRendered(element: HTMLElement): boolean {
  return typeof element.checkVisibility !== 'function' || element.checkVisibility();
}

/**
 * The viewport's edge distances, read when it scrolls, resizes or its children change (without
 * waiting for an animation frame), and once a frame when content deeper inside changes, through the
 * region's shared observer. Scrolling to the top or bottom calls the edge callbacks; with `stickToBottom` a viewport scrolled to the bottom follows
 * new content until the reader scrolls up.
 */
export function useScrollEdges(
  viewportRef: RefObject<HTMLDivElement | null>,
  observer: SharedViewportObserver,
  { enabled, stickToBottom, onTopReached, onBottomReached }: ScrollEdgesOptions,
) {
  const [edges, setEdges] = useState(noEdges);
  const previous = useRef(noEdges);
  const published = useRef(noEdges);
  const isPinned = useRef(true);
  const lastRange = useRef(0);
  const latestRef = useLatest({ stickToBottom, onTopReached, onBottomReached });

  const read = useCallback(
    (fromScroll: boolean) => {
      const element = viewportRef.current;
      if (!element || !isRendered(element)) return;
      // A scroll that comes with a new extent is the browser's (scroll anchoring or clamping on a
      // content change), not the reader's, so it keeps the reader's pin.
      const range = element.scrollHeight - element.clientHeight;
      const isReader = fromScroll && range === lastRange.current;
      lastRange.current = range;
      if (!isReader && latestRef.current.stickToBottom && isPinned.current)
        element.scrollTop = element.scrollHeight;
      const next = readScrollEdges(element);
      const before = previous.current;
      previous.current = next;
      if (isReader) isPinned.current = next.yEnd <= 1;
      if (fromScroll) reportEdgesReached(before, next, latestRef.current);
      // Compared with the last published edges, not in an updater, which would still render and
      // commit; capped, so scrolling far from every edge renders nothing.
      const capped = capEdges(next);
      if (isShallowEqual(published.current, capped)) return;
      published.current = capped;
      setEdges(capped);
    },
    [viewportRef, latestRef],
  );

  useEffect(() => {
    if (!enabled) return undefined;
    return observer.subscribe(() => read(false));
  }, [enabled, observer, read]);

  const onScroll = useCallback(() => read(true), [read]);
  return { edges: enabled ? edges : noEdges, onScroll };
}
