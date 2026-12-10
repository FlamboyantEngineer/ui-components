import { type RefObject, useMemo } from 'react';
import type { Placement } from '../../core/props.js';
import { DEFAULT_DROPDOWN_OFFSET, DEFAULT_POINT_OFFSET } from '../../utils/overlay-defaults.js';
import { createOverlayPointRect } from '../../utils/overlay-position.js';
import type { MenuOverlayProps } from '../menu/menu.js';
import type { MenuAnchor } from './menu-controller.js';

/** Whether an anchor is an element rather than a point. */
export function isElementAnchor(anchor: MenuAnchor): anchor is Element {
  return 'getBoundingClientRect' in anchor;
}

interface MenuAnchorOptions {
  anchor: MenuAnchor | null;
  /** Placement against an element anchor; omitted, the menu opens at its bottom start corner. */
  placement?: Placement | undefined;
  /** Placement at a point anchor. Defaults to `end top`, as native menus open. */
  pointPlacement?: Placement | undefined;
  /** The element a point menu belongs to (React Aria closes the menu when its scroll parent scrolls). */
  owner: RefObject<Element | null>;
}

type MenuAnchorProps = Pick<
  MenuOverlayProps,
  'triggerRef' | 'getTargetRect' | 'placement' | 'offset'
>;

/** A zero-size rect at a viewport point, in the shape React Aria's positioning reads. */
function toPointRect(x: number, y: number): DOMRect {
  const rect = createOverlayPointRect(x, y);
  return { ...rect, x, y, toJSON: () => rect };
}

/** The point just below an element's bottom edge at its inline start: left, or right right to left. */
function bottomStartOf(element: Element): DOMRect {
  const rect = element.getBoundingClientRect();
  const view = element.ownerDocument.defaultView;
  const isRtl = view?.getComputedStyle(element).direction === 'rtl';
  return toPointRect(isRtl ? rect.right : rect.left, rect.bottom + DEFAULT_DROPDOWN_OFFSET);
}

/**
 * A menu at a point runs from the point toward the inline end, its top edge on the point, as native
 * menus do: placed after the point (`end top`), React Aria slides it up along the point's side until
 * it fits and caps its height only when it is taller than the viewport, where `bottom start` would
 * flip it above the point and cut it to the room there.
 */
const defaultPointPlacement: Placement = 'end top';

/**
 * The popover props that place a menu at its anchor: after a viewport point, sliding up to fit;
 * against an element with `placement`; or, with no `placement`, at the element's bottom start corner
 * the same way. A moved point is a new `getTargetRect`, which `MenuOverlay` follows without
 * reopening the menu; an element is measured each time the menu is placed, so it follows the
 * element too.
 */
export function useMenuAnchor({
  anchor,
  placement,
  pointPlacement = defaultPointPlacement,
  owner,
}: MenuAnchorOptions): MenuAnchorProps {
  const element = anchor && isElementAnchor(anchor) ? anchor : null;
  const point = anchor && !isElementAnchor(anchor) ? anchor : null;

  const triggerRef = useMemo<RefObject<Element | null>>(
    () => ({
      get current() {
        return element ?? owner.current;
      },
    }),
    [element, owner],
  );
  const pointX = point?.x;
  const pointY = point?.y;
  const getTargetRect = useMemo(() => {
    if (pointX !== undefined && pointY !== undefined) return () => toPointRect(pointX, pointY);
    if (element && !placement) return () => bottomStartOf(element);
    return undefined;
  }, [pointX, pointY, element, placement]);

  if (!getTargetRect) return { triggerRef, placement };
  if (!point) return { triggerRef, getTargetRect, placement: defaultPointPlacement, offset: 0 };
  return { triggerRef, getTargetRect, placement: pointPlacement, offset: DEFAULT_POINT_OFFSET };
}
