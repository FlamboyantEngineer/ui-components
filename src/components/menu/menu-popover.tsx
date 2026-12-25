'use client';

import {
  createContext,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useState,
} from 'react';
import type { OverlayPositionProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import {
  OverlayTriggerStateContext,
  Popover as AriaPopover,
  PopoverContext,
  RootMenuTriggerStateContext,
  useInteractOutside,
  useSlottedContext,
} from '../../primitives/index.js';
import { FormBoundary } from '../../utils/form-boundary.js';
import { isElement } from '../../utils/is-element.js';
import {
  DEFAULT_DROPDOWN_OFFSET,
  DEFAULT_OVERLAY_GUTTER,
  SUBMENU_OFFSET,
} from '../../utils/overlay-defaults.js';
import { useFollowAnchor } from '../../utils/use-follow-anchor.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useScrollGuardedState } from '../../utils/use-scroll-guarded-state.js';
import { gutterTranslate, PopoverPresence, usePopoverGutter } from '../popover/popover.js';
import { type PortalProps, triggerWidthProperty, useLayerZIndex } from '../portal/portal.js';
import { MenuFlowContext } from './menu-context.js';
import { MenuFlowScope, submenuPlacement } from './menu-flow.js';
import { useSubmenuShift } from './submenu-shift.js';

export interface MenuPopoverProps extends BaseProps, OverlayPositionProps, RefProps<HTMLElement> {
  /**
   * The overlay layer, which sets the z-index and `data-layer`. Defaults to the enclosing menu
   * popover's layer, or `dropdown`.
   */
  layer?: PortalProps['layer'];
  children?: ReactNode;
}

/**
 * What the family's own composites (context menu, menubar) also set on a menu popover: an open
 * state and anchor held outside a `MenuTrigger`, and a popover that leaves the page usable.
 */
export interface MenuOverlayProps extends MenuPopoverProps {
  isOpen?: boolean | undefined;
  onOpenChange?: ((isOpen: boolean) => void) | undefined;
  /** The element it is placed against, or that owns a point anchor. */
  triggerRef?: RefObject<Element | null> | undefined;
  /** Places it against this viewport rectangle instead of the trigger's. */
  getTargetRect?: (() => DOMRect) | undefined;
  /**
   * Leaves the page outside reachable, visible to assistive technology and scrollable. Defaults to
   * true; false blocks the page while the menu is open.
   */
  isNonModal?: boolean | undefined;
  /** Asked with the element pressed before an outside press closes it; false keeps it open. */
  shouldCloseOnInteractOutside?: ((element: Element) => boolean) | undefined;
  onContextMenu?: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  'aria-label'?: string | undefined;
  /** Sizes the surface to its anchor's width, published as `--ui-trigger-width`. */
  matchTriggerWidth?: boolean | undefined;
  /** The element it stays inside, such as the panel that holds its anchor. Defaults to the body. */
  boundaryElement?: Element | null | undefined;
}

const hooks = createHooks('menu-popover');

const matchedWidth = { ...triggerWidthProperty, width: 'var(--ui-trigger-width)' } as const;

const noTrigger: RefObject<Element | null> = { current: null };

const MenuLayerContext = createContext<PortalProps['layer']>(undefined);
const MenuNonModalContext = createContext(true);
const MenuSurfaceContext = createContext<Set<HTMLElement> | null>(null);

/** Portalled submenus belong to the same outside-press boundary as their parent menu. */
function useMenuSurface({ ref, isNonModal, shouldCloseOnInteractOutside }: MenuOverlayProps) {
  const state = useContext(RootMenuTriggerStateContext);
  const popover = useSlottedContext(PopoverContext);
  const inherited = useContext(MenuSurfaceContext);
  const [own] = useState(() => new Set<HTMLElement>());
  const group = inherited ?? own;
  const [surface, forwardRef] = useForwardedRef(ref);
  const setRef = useCallback(
    (element: HTMLElement | null) => {
      if (surface.current) group.delete(surface.current);
      if (element) group.add(element);
      forwardRef(element);
    },
    [surface, group, forwardRef],
  );
  useInteractOutside({
    ref: surface,
    isDisabled: !isNonModal || inherited !== null || !state?.isOpen,
    onInteractOutside: (event) => {
      const target = event.target;
      if (!isElement(target)) return;
      if ([...group].some((element) => element.contains(target))) return;
      // The trigger toggles on press; an outside close first would let that press reopen it.
      if (popover?.trigger === 'MenuTrigger' && popover.triggerRef?.current?.contains(target))
        return;
      if (shouldCloseOnInteractOutside?.(target) !== false) state?.close();
    },
  });
  return { group, ref: setRef, scrollRef: surface };
}

/**
 * Keeps a root menu on its trigger, or its point, as the page moves under it or the point changes.
 * A nonmodal one also stays open while the page scrolls: React Aria closes it on any scroll of the
 * trigger's scroll containers, the page included, and a queued scroll event of an ancestor that
 * has not moved since opening is ignored too; only a real scroll of an element holding the trigger
 * still closes it, since the popover cannot follow that.
 */
function useMenuFollow(isSubmenu: boolean, isNonModal: boolean, props: MenuOverlayProps) {
  const state = useContext(OverlayTriggerStateContext);
  const popover = useSlottedContext(PopoverContext);
  const isOpen = props.isOpen ?? state?.isOpen ?? false;
  const triggerRef = props.triggerRef ?? popover?.triggerRef ?? noTrigger;
  const isActive = isNonModal && !isSubmenu;
  const shouldUpdatePosition = useFollowAnchor({
    anchorRef: triggerRef,
    isOpen: isOpen && !isSubmenu,
    target: props.getTargetRect,
  });
  const guarded = useScrollGuardedState({
    isOpen: props.isOpen,
    onOpenChange: props.onOpenChange,
    triggerRef,
    isGuarded: isActive && !isSubmenu,
    followsPage: true,
  });
  return { state: guarded, shouldUpdatePosition };
}

/** The translation of the popover: the page's scrollbar gutter, then a submenu's own shift. */
function toTranslate(placement: string | null, gutter: number, shift: number) {
  if (shift === 0) return gutterTranslate(placement, gutter);
  return `${shift + (placement === 'left' ? gutter : 0)}px 0`;
}

/**
 * The floating surface of a menu with the options the family's composites need (React Aria
 * `Popover`), stacked on an overlay layer. A submenu popover sits beside its trigger item,
 * overlapping the parent menu, on its layer.
 */
export function MenuOverlay({
  layer,
  offset,
  crossOffset,
  containerPadding = DEFAULT_OVERLAY_GUTTER,
  className,
  children,
  ref,
  isNonModal,
  isOpen,
  onOpenChange,
  matchTriggerWidth = false,
  boundaryElement,
  ...rest
}: MenuOverlayProps) {
  const inheritedNonModal = useContext(MenuNonModalContext);
  const nonModal = isNonModal ?? inheritedNonModal;
  const outside = { ...rest, ref, isNonModal: nonModal };
  const { group, ref: surfaceRef, scrollRef } = useMenuSurface(outside);
  const inherited = useContext(MenuLayerContext);
  const resolved = layer ?? inherited ?? 'dropdown';
  const zIndex = useLayerZIndex(resolved);
  const isSubmenu = useSlottedContext(PopoverContext)?.trigger === 'SubmenuTrigger';
  const open = useMenuFollow(isSubmenu, nonModal, { ...rest, isOpen, onOpenChange });
  const parentFlow = useContext(MenuFlowContext);
  const [surface, setSurface] = useState<HTMLElement | null>(null);
  const surfaceRefs = useMergedRefs(surfaceRef, setSurface);
  const gutter = usePopoverGutter(surface);
  const submenu = useSubmenuShift(scrollRef, isSubmenu);
  const width = matchTriggerWidth ? matchedWidth : undefined;
  return (
    <>
      <PopoverPresence
        isOpen={isOpen}
        triggerRef={rest.triggerRef}
        onClose={() => onOpenChange?.(false)}
        closesOnPress={rest.shouldCloseOnInteractOutside}
      />
      <OverlayTriggerStateContext value={open.state}>
        <AriaPopover
          {...rest}
          {...(boundaryElement ? { boundaryElement } : {})}
          placement={rest.placement ?? (isSubmenu ? submenuPlacement(parentFlow) : undefined)}
          shouldUpdatePosition={open.shouldUpdatePosition}
          ref={surfaceRefs}
          scrollRef={scrollRef}
          isNonModal={nonModal}
          {...hooks.root({ className, props: rest, data: { layer: resolved } })}
          offset={offset ?? (isSubmenu ? SUBMENU_OFFSET : DEFAULT_DROPDOWN_OFFSET)}
          crossOffset={crossOffset ?? (isSubmenu ? submenu.crossOffset : 0)}
          containerPadding={containerPadding}
          style={({ placement }) => ({
            ...width,
            zIndex,
            translate: toTranslate(placement, gutter, submenu.shift),
          })}
        >
          {({ placement }) => (
            <MenuFlowScope
              surface={scrollRef}
              isSubmenu={isSubmenu}
              placement={placement}
              onPlaced={() => submenu.measure(placement === 'left' ? gutter : 0)}
            >
              <MenuSurfaceContext value={group}>
                <MenuNonModalContext value={nonModal}>
                  <MenuLayerContext value={resolved}>
                    <FormBoundary>{children}</FormBoundary>
                  </MenuLayerContext>
                </MenuNonModalContext>
              </MenuSurfaceContext>
            </MenuFlowScope>
          )}
        </AriaPopover>
      </OverlayTriggerStateContext>
    </>
  );
}

/**
 * The floating surface of a menu or submenu, placed against the `MenuTrigger` or `SubmenuTrigger`
 * that holds it and stacked on an overlay layer.
 */
export function MenuPopover(props: MenuPopoverProps) {
  return <MenuOverlay {...props} />;
}
