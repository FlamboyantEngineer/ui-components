'use client';

import { type RefObject, useState } from 'react';
import { PopoverContext, useSlottedContext } from '../../primitives/index.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { DEFAULT_OVERLAY_GUTTER, SUBMENU_CROSS_OFFSET } from '../../utils/overlay-defaults.js';

/**
 * How far a submenu moves back over its parent, in pixels to the right, so that a box from `left`
 * to `right` stays inside a viewport too narrow for the two side by side; 0 while it fits. The
 * left edge wins where even the submenu alone is wider than the viewport.
 */
export function resolveSubmenuShift({
  left,
  right,
  viewportWidth,
}: {
  left: number;
  right: number;
  viewportWidth: number;
}): number {
  const toLeftEdge = DEFAULT_OVERLAY_GUTTER - left;
  if (toLeftEdge > 0) return toLeftEdge;
  const toRightEdge = viewportWidth - DEFAULT_OVERLAY_GUTTER - right;
  return toRightEdge < 0 ? Math.max(toRightEdge, toLeftEdge) : 0;
}

/** The horizontal translation the element is drawn with, such as an earlier shift. */
function readTranslation(element: HTMLElement): number {
  return Number.parseFloat(element.style.translate) || 0;
}

/**
 * The shift of the submenu `surface`, measured after each render, since a new position renders again. React Aria flips a submenu to the side with more room but leaves it past the edge where
 * neither side holds it.
 */
export function useSubmenuShift(surface: RefObject<HTMLElement | null>, isSubmenu: boolean) {
  const popover = useSlottedContext(PopoverContext);
  const [shift, setShift] = useState(0);
  const [itemHeight, setItemHeight] = useState(0);
  return {
    shift,
    /**
     * Where it starts along its parent: beside its item, or under the item while it covers the
     * parent, so it never opens under the pointer that rests on the item.
     */
    crossOffset: shift === 0 ? SUBMENU_CROSS_OFFSET : itemHeight,
    /** Call after each render; `gutter` is the translation the placement itself needs. */
    measure: (gutter: number) => {
      const element = surface.current;
      if (!element || !isSubmenu) return;
      const { left, right, width } = element.getBoundingClientRect();
      if (width === 0) return;
      const item = popover?.triggerRef?.current;
      if (isHTMLElement(item)) setItemHeight(item.offsetHeight);
      const placed = gutter - readTranslation(element);
      setShift(
        resolveSubmenuShift({
          left: left + placed,
          right: right + placed,
          viewportWidth: element.ownerDocument.documentElement.clientWidth,
        }),
      );
    },
  };
}
