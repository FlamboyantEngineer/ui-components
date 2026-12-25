'use client';

import { type ReactNode, type RefObject, useContext, useLayoutEffect, useState } from 'react';
import type { Placement } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { DEFAULT_OVERLAY_GUTTER } from '../../utils/overlay-defaults.js';
import { type MenuFlow, MenuFlowContext } from './menu-context.js';

/** Where a submenu opens beside its item, on the side its parent menu's flow names. */
export function submenuPlacement(flow: MenuFlow): Placement {
  return flow === 'start' ? 'start top' : 'end top';
}

interface FlowRoom {
  /** The menu's box in the viewport. */
  rect: Pick<DOMRect, 'left' | 'right' | 'width'>;
  /** The viewport's width without its scrollbar. */
  viewportWidth: number;
  /** The side the menu would rather keep its submenus on. */
  preferred: MenuFlow;
  isRightToLeft: boolean;
}

/**
 * The side a menu's submenus open on: the preferred one while a menu as wide as this one fits
 * there, otherwise the other side when it fits there, otherwise the side with more room.
 */
export function chooseMenuFlow({ rect, viewportWidth, preferred, isRightToLeft }: FlowRoom) {
  const right = viewportWidth - rect.right - DEFAULT_OVERLAY_GUTTER;
  const left = rect.left - DEFAULT_OVERLAY_GUTTER;
  const endRoom = isRightToLeft ? left : right;
  const startRoom = isRightToLeft ? right : left;
  const preferredRoom = preferred === 'end' ? endRoom : startRoom;
  const otherRoom = preferred === 'end' ? startRoom : endRoom;
  const other: MenuFlow = preferred === 'end' ? 'start' : 'end';
  if (preferredRoom >= rect.width) return preferred;
  if (otherRoom >= rect.width) return other;
  return preferredRoom >= otherRoom ? preferred : other;
}

/** The reading side a submenu opened on, from the physical side React Aria placed it on. */
function openedSide(placement: string | null, isRightToLeft: boolean): MenuFlow {
  if (placement !== 'left' && placement !== 'right') return 'end';
  return (placement === 'left') === isRightToLeft ? 'end' : 'start';
}

interface MenuFlowScopeProps {
  surface: RefObject<HTMLElement | null>;
  isSubmenu: boolean;
  /** The side React Aria placed the popover on (`data-placement`). */
  placement: string | null;
  /** Called after each render of the placed popover, to measure where it stands. */
  onPlaced: () => void;
  children: ReactNode;
}

/**
 * Publishes the side this menu's submenus open on, measured after each placement: a submenu keeps
 * going the way it opened, so a level flipped toward the start does not fold back over its
 * parent, and a menu without room at its end sends its submenus toward the start.
 */
export function MenuFlowScope({
  surface,
  isSubmenu,
  placement,
  onPlaced,
  children,
}: MenuFlowScopeProps) {
  const inherited = useContext(MenuFlowContext);
  const { direction } = useLocale();
  const [flow, setFlow] = useState<MenuFlow>(inherited);
  useLayoutEffect(() => {
    if (placement) onPlaced();
  });
  useLayoutEffect(() => {
    const element = surface.current;
    if (!element || !placement) return undefined;
    const isRightToLeft = direction === 'rtl';
    const measure = () =>
      setFlow(
        chooseMenuFlow({
          rect: element.getBoundingClientRect(),
          viewportWidth: element.ownerDocument.documentElement.clientWidth,
          preferred: isSubmenu ? openedSide(placement, isRightToLeft) : 'end',
          isRightToLeft,
        }),
      );

    measure();
    const view = element.ownerDocument.defaultView;
    view?.addEventListener('resize', measure);
    return () => view?.removeEventListener('resize', measure);
  }, [surface, placement, direction, isSubmenu]);
  return <MenuFlowContext value={flow}>{children}</MenuFlowContext>;
}
