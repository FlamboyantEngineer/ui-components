import { isShadowRoot } from './is-element.js';
import { isShallowEqual } from './is-shallow-equal.js';
import { getRenderedParent } from './rendered-parent.js';

// Re-solving an overlay a component positions itself when its anchor or the page moves under it.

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

function readSize(element: Element) {
  const { width, height } = element.getBoundingClientRect();
  return { width, height };
}

/**
 * Where the scrolls of every scroller around `element` can be heard: its window, and each shadow
 * root it is rendered in, its own or one that slots it, since a scroll inside a shadow tree does
 * not leave it.
 */
function scrollListenerTargets(element: Element, view: Window): EventTarget[] {
  const targets: EventTarget[] = [view];
  for (let node: Element | null = element; node; node = getRenderedParent(node)) {
    if (node.parentNode && isShadowRoot(node.parentNode)) targets.push(node.parentNode);
  }
  return targets;
}

/**
 * Calls `update` at once, then again, at most once per animation frame, whenever any scroll
 * container around the anchor scrolls (in its document or in a shadow root holding it), its window resizes, or the anchor or overlay changes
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
  const scrollTargets = scrollListenerTargets(anchor, view);
  for (const target of scrollTargets) target.addEventListener('scroll', schedule, listening);
  view.addEventListener('resize', schedule, { passive: true });
  // A resize observer reports each element once after `observe`, a frame later, whether or not
  // it changed: that first report moves the overlay only when the size differs from the start.
  const observed = overlay ? [anchor, overlay] : [anchor];
  const startSizes = new Map(observed.map((element) => [element, readSize(element)]));
  const onResize = (entries: readonly ResizeObserverEntry[]) => {
    const changed = entries.some(({ target }) => {
      const start = startSizes.get(target);
      if (!start) return true;
      startSizes.delete(target);
      return !isShallowEqual(start, readSize(target));
    });
    if (changed) schedule();
  };
  const observer =
    typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(onResize) : null;
  for (const element of observed) observer?.observe(element);

  update();
  if (everyFrame) request();

  return () => {
    active = false;
    for (const target of scrollTargets) target.removeEventListener('scroll', schedule, listening);
    view.removeEventListener('resize', schedule);
    observer?.disconnect();
    if (frame !== null) view.cancelAnimationFrame(frame);
  };
}
