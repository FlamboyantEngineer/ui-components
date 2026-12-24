'use client';

import { useLayoutEffect } from 'react';
import { observeSizes } from './observe-changes.js';
import { getRenderedParent } from './rendered-parent.js';
import { useLatest } from './use-latest.js';

/** Sub-pixel rounding two widths may differ by without the room changing. */
const tolerance = 1;

/** The element and everything around it, outward, across shadow roots. */
function listAncestors(element: Element): Element[] {
  const ancestors: Element[] = [];
  for (let node: Element | null = element; node; node = getRenderedParent(node))
    ancestors.push(node);
  return ancestors;
}

/** An element's content-box width as laid out, which a resize observer reports. */
function contentWidth(element: Element, view: Window): number {
  const style = view.getComputedStyle(element);
  const edges = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'] as const;
  const inset = edges.reduce((sum, edge) => sum + (Number.parseFloat(style[edge]) || 0), 0);
  return Math.max(0, element.getBoundingClientRect().width - inset);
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
    if (!isActive || !element || !view) return undefined;
    const ancestors = listAncestors(element);
    // Start from the widths laid out now, not from the observer's first report, which comes a frame
    // later: a box that grows in between still counts.
    const widths = new Map<Element, number>();
    for (const ancestor of ancestors) widths.set(ancestor, contentWidth(ancestor, view));
    return observeSizes(ancestors, (entries) => {
      const grown = new Set<Element>();
      for (const { target, contentRect } of entries) {
        const known = widths.get(target);
        if (known !== undefined && contentRect.width > known + tolerance) grown.add(target);
        widths.set(target, contentRect.width);
      }
      if (grown.size > 0 && !grown.has(element)) latest.current.onGrow();
    });
  }, [isActive, latest]);
}
