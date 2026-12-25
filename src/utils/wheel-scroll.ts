// Wheel input as pixels, and the scroller inside a container that a wheel step should scroll before
// the container handles the wheel itself.

import { getOwnerWindow } from './owner-window.js';

/** The pixels one line of wheel input stands for. */
const wheelLineHeight = 16;

/** A wheel event's travel in pixels: lines count 16 pixels and pages the `page` size. */
export function toWheelPixels(
  event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode'>,
  page: { width: number; height: number },
) {
  if (event.deltaMode === 1) {
    return { x: event.deltaX * wheelLineHeight, y: event.deltaY * wheelLineHeight };
  }
  if (event.deltaMode === 2) return { x: event.deltaX * page.width, y: event.deltaY * page.height };
  return { x: event.deltaX, y: event.deltaY };
}

const scrollingOverflow = new Set(['auto', 'scroll', 'overlay']);

/** Pixels left, below which a scroller counts as at its end: a position may be fractional. */
const edgeTolerance = 1;

/** Whether a scroller has room left in the direction of `delta` along one axis. */
function hasRoom(
  delta: number,
  { position, size, extent }: { position: number; size: number; extent: number },
): boolean {
  if (delta === 0) return false;
  const travelled = Math.abs(position);
  return (delta > 0 ? extent - size - travelled : travelled) > edgeTolerance;
}

/** How an element scrolls: right to left, and its computed overflow, `auto` unless given. */
interface ScrollAxes {
  rtl: boolean;
  overflowX?: string;
  overflowY?: string;
}

/** Whether `step`, in pixels, would scroll `element` along an axis whose `overflow` scrolls. */
export function canScrollStep(
  element: Element,
  step: { x: number; y: number },
  { rtl, overflowX = 'auto', overflowY = 'auto' }: ScrollAxes,
): boolean {
  // In RTL, negative physical input increases the distance from the inline start.
  const x = rtl ? -step.x : step.x;
  const down = {
    position: element.scrollTop,
    size: element.clientHeight,
    extent: element.scrollHeight,
  };
  const across = {
    position: element.scrollLeft,
    size: element.clientWidth,
    extent: element.scrollWidth,
  };
  return (
    (scrollingOverflow.has(overflowY) && hasRoom(step.y, down)) ||
    (scrollingOverflow.has(overflowX) && hasRoom(x, across))
  );
}

/**
 * The nearest element from `target` up to, but not including, `boundary` that can still scroll by
 * `step`, so it keeps the wheel; null when none can, and the boundary may take the wheel.
 */
export function findWheelScroller(
  target: EventTarget | null,
  boundary: Element,
  step: { x: number; y: number },
): Element | null {
  const view = getOwnerWindow(boundary);
  let node = target instanceof view.Element ? target : null;
  while (node && node !== boundary && boundary.contains(node)) {
    const { direction, overflowX, overflowY } = view.getComputedStyle(node);
    // A text area scrolls its own text whatever the stylesheet says.
    const overflow = node.localName === 'textarea' ? {} : { overflowX, overflowY };
    if (canScrollStep(node, step, { rtl: direction === 'rtl', ...overflow })) return node;
    node = node.parentElement;
  }
  return null;
}
