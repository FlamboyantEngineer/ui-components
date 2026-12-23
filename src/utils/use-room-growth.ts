'use client';

import { useLayoutEffect } from 'react';
import { isShadowRoot } from './is-element.js';
import { useLatest } from './use-latest.js';

/** Sub-pixel rounding two widths may differ by without the room changing. */
const tolerance = 1;

/** The element and everything around it, outward, across shadow roots. */
function listAncestors(element: Element): Element[] {
  const ancestors: Element[] = [];
  let node: Element | null = element;
  while (node) {
    ancestors.push(node);
    const root = node.getRootNode();
    node = node.parentElement ?? (isShadowRoot(root) ? root.host : null);
  }
  return ancestors;
}

/**
 * Calls `onGrow` when a box around the element becomes wider while the element does not: an element
 * as wide as its own content, or inside such a box, never reports that it has more room itself. An
 * element that grows with the boxes around it already shows its room and calls nothing. Watches
 * only while `isActive`, from the sizes the boxes have then.
 */
export function useRoomGrowth(
  getElement: () => Element | null | undefined,
  { isActive, onGrow }: { isActive: boolean; onGrow: () => void },
): void {
  const latest = useLatest({ getElement, onGrow });
  useLayoutEffect(() => {
    const element = latest.current.getElement();
    const view = element?.ownerDocument.defaultView;
    if (!isActive || !element || !view || !('ResizeObserver' in view)) return undefined;
    const widths = new Map<Element, number>();
    const observer = new view.ResizeObserver((entries) => {
      const grown = new Set<Element>();
      for (const { target, contentRect } of entries) {
        const known = widths.get(target);
        if (known !== undefined && contentRect.width > known + tolerance) grown.add(target);
        widths.set(target, contentRect.width);
      }
      if (grown.size > 0 && !grown.has(element)) latest.current.onGrow();
    });
    for (const ancestor of listAncestors(element)) observer.observe(ancestor);
    return () => observer.disconnect();
  }, [isActive, latest]);
}
