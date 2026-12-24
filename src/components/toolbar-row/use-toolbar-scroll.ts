'use client';

import { type FocusEvent, type PointerEvent, useMemo, useRef } from 'react';
import { useLocale } from '../../primitives/index.js';
import { isHTMLElement, nodeOf } from '../../utils/is-element.js';
import { listenPointerRelease } from '../../utils/pointer-drag.js';
import { measureInScroller, resolveRevealLeft } from '../../utils/scroll-geometry.js';
import {
  scrollStripPage,
  scrollStripTo,
  useScrollStripOverflow,
} from '../../utils/use-scroll-strip-overflow.js';

type Edge = 'start' | 'end';

/** How far the visible overlays (scroll buttons, fades) cover each side of the strip, in its own pixels. */
function measureCoveredInsets(strip: HTMLElement, overlays: readonly Element[]) {
  const { clientWidth, scrollLeft } = strip;
  let left = 0;
  let right = 0;
  for (const overlay of overlays) {
    if (!isHTMLElement(overlay) || overlay.hidden) continue;
    const { width, ...box } = measureInScroller(overlay, strip);
    const start = box.left - scrollLeft;
    const end = start + width;
    if (width === 0 || end <= 0 || start >= clientWidth) continue;
    if (start + end < clientWidth) left = Math.max(left, end);
    else right = Math.max(right, clientWidth - start);
  }
  return { left, right };
}

/** Scrolls the strip so a focused tool lies clear of the overlays beside the strip that cover it. */
function revealTool(strip: HTMLElement, tool: Element) {
  const overlays = Array.from(strip.parentElement?.children ?? []).filter((node) => node !== strip);
  const next = resolveRevealLeft(strip, tool, { insets: measureCoveredInsets(strip, overlays) });
  if (next !== strip.scrollLeft) scrollStripTo(strip, next, 'instant');
}

/**
 * A horizontal strip of tools that scrolls between edge controls drawn beside it: the strip's ref,
 * which edges hide tools, paging toward an edge, and handlers for the strip's parent that scroll a
 * focused tool clear of those controls, unless a press put focus there. With `isActive` false the
 * strip is left alone.
 */
export function useToolbarScroll(isActive = true) {
  const rtl = useLocale().direction === 'rtl';
  const stripRef = useRef<HTMLDivElement | null>(null);
  // The overflow tracking sees the strip only while active, so an inactive strip gets no listeners.
  const activeRef = useMemo(
    () => ({
      get current() {
        return isActive ? stripRef.current : null;
      },
    }),
    [isActive],
  );
  const { overflow: edges, syncOverflow } = useScrollStripOverflow(activeRef);
  const pageToward = (edge: Edge) => {
    if (!stripRef.current) return;
    scrollStripPage(stripRef.current, { edge, rtl });
    syncOverflow();
  };
  const pressedRef = useRef<Node | null>(null);
  const onPointerDownCapture = (event: PointerEvent<HTMLElement>) => {
    const pressed = nodeOf(event.target);
    if (!isActive || !stripRef.current?.contains(pressed)) return;
    pressedRef.current = pressed;
    const release = () => {
      if (pressedRef.current === pressed) pressedRef.current = null;
    };
    const { currentTarget: element, pointerId } = event;
    listenPointerRelease({ element, pointerId, onRelease: release, onCancel: release });
  };
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const strip = stripRef.current;
    if (!isActive || !strip || event.target === strip || !strip.contains(event.target)) return;
    // Scrolling the pressed tool would take it from under the pointer, and the press with it.
    if (pressedRef.current && event.target.contains(pressedRef.current)) return;
    revealTool(strip, event.target);
  };
  return { stripRef, edges, syncOverflow, pageToward, handlers: { onFocus, onPointerDownCapture } };
}
