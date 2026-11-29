// Re-solving an overlay a component positions itself when its anchor or the page moves under it.

import { isShadowRoot } from './is-element.js';
import { isShallowEqual } from './is-shallow-equal.js';
import { getRenderedParent } from './rendered-parent.js';

export interface OverlayAutoUpdateOptions {
  /** The element the overlay is anchored to. */
  anchor: Element;
  /** The overlay itself, whose size changes also call for a new solution. */
  overlay?: Element | undefined;
  /** Solves and applies the overlay's placement again. */
  update: () => void;
  /** Also compare the anchor's box every animation frame, for anchors that move on their own. */
  everyFrame?: boolean | undefined;
}

interface BoxSnapshot {
  left: number;
  top: number;
  width: number;
  height: number;
}

function snapshot(element: Element): BoxSnapshot {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}

/**
 * Calls `update` at once, then again, at most once per animation frame, whenever any scroll
 * container in the anchor's document scrolls, its window resizes, or the anchor or overlay changes
 * size; with `everyFrame`, also whenever the anchor's box moves. Returns the function that stops.
 */
export function autoUpdateOverlay({
  anchor,
  overlay,
  update,
  everyFrame = false,
}: OverlayAutoUpdateOptions): () => void {
  const view = anchor.ownerDocument.defaultView ?? window;
  let active = true;
  let frame: number | null = null;
  let needsUpdate = false;
  let last = everyFrame ? snapshot(anchor) : null;
  const request = () => {
    if (active) frame ??= view.requestAnimationFrame(compare);
  };
  const compare = () => {
    frame = null;
    if (!active) return;
    if (last) {
      const next = snapshot(anchor);
      needsUpdate ||= !isShallowEqual(last, next);
      last = next;
    }
    if (needsUpdate) {
      needsUpdate = false;
      update();
    }
    if (everyFrame) request();
  };
  const schedule = () => {
    needsUpdate = true;
    request();
  };
  const listening = { capture: true, passive: true } as const;
  // Element scroll events stay in their tree. A slotted anchor can move in a shadow root
  // outside its own tree, and a nested shadow host can move inside another root.
  const scrollRoots: EventTarget[] = [view];
  for (let node: Element | null = anchor; node; node = getRenderedParent(node)) {
    if (node.parentNode && isShadowRoot(node.parentNode)) scrollRoots.push(node.parentNode);
  }
  for (const root of scrollRoots) root.addEventListener('scroll', schedule, listening);
  view.addEventListener('resize', schedule, { passive: true });
  const observer =
    typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(schedule) : null;
  observer?.observe(anchor);
  if (overlay) observer?.observe(overlay);

  update();
  if (everyFrame) request();

  return () => {
    active = false;
    for (const root of scrollRoots) root.removeEventListener('scroll', schedule, listening);
    view.removeEventListener('resize', schedule);
    observer?.disconnect();
    if (frame !== null) view.cancelAnimationFrame(frame);
  };
}
