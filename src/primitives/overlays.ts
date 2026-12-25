'use client';

// Dialogs, modals, popovers, sheets, tooltips, previews and toasts.

import {
  createElement,
  Fragment,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import {
  type AriaPositionProps,
  useOverlayPosition as useAriaOverlayPosition,
  useUNSAFE_PortalContext,
} from 'react-aria';
import {
  Modal as AriaModal,
  ModalOverlay as AriaModalOverlay,
  type ModalOverlayProps,
  OverlayArrow as AriaOverlayArrow,
  type OverlayArrowProps,
  Popover as AriaPopover,
  PopoverContext,
  type PopoverProps,
  Tooltip as AriaTooltip,
  type TooltipProps,
  useSlottedContext,
} from 'react-aria-components';
import { containsComposed } from '../utils/composed-focus.js';
import { isHTMLElement } from '../utils/is-element.js';
import { mergeRefs } from '../utils/merge-props.js';
import { useOpenerGuard, useOpenerRecovery } from '../utils/opener-recovery.js';
import { toScrolledBoundary } from '../utils/overlay-boundary.js';
import { keepOverlayFocus } from '../utils/overlay-focus.js';
import { keepArrowPlacement, keepOverlayPlacement } from '../utils/overlay-placement.js';
import { settleCancelledAnimations } from '../utils/settle-animations.js';
import { useMergedRefs } from '../utils/use-merged-refs.js';
import { useOwnWindowBlock } from './window-block.js';

export { Dialog } from './own-names.js';
export { useOwnWindowBlock } from './window-block.js';
export {
  UNSAFE_PortalProvider,
  useInteractOutside,
  useModalOverlay,
  useOverlayTrigger,
  usePreviewTrigger,
  useTooltipTrigger,
} from 'react-aria';
export type { Placement, QueuedToast, TooltipTriggerState } from 'react-aria-components';
export {
  DialogContext,
  DialogTrigger,
  OverlayTriggerStateContext,
  PopoverContext,
  Sheet,
  SheetBackdrop,
  SheetContent,
  SheetOverlay,
  SheetTrigger,
  TooltipContext,
  TooltipTrigger,
  TooltipTriggerStateContext,
  UNSTABLE_Toast,
  UNSTABLE_ToastContent,
  UNSTABLE_ToastList,
  UNSTABLE_ToastQueue,
  UNSTABLE_ToastRegion,
  UNSTABLE_ToastStateContext,
} from 'react-aria-components';
export { useOverlayTriggerState } from 'react-stately';

/** What a popover and a dialog's overlay share: focus after a fallback and exits that end. */
const keepOverlay = mergeRefs(keepOverlayFocus, settleCancelledAnimations);
const keepPlacedOverlay = mergeRefs(keepOverlayPlacement, keepOverlay);

/** Renders `overlay`, which blocks the page around it in the frame or popup window it is in. */
function BlockedWindow({
  overlayRef,
  isBlocking,
  children,
}: {
  overlayRef: RefObject<Element | null>;
  isBlocking: boolean;
  children?: ReactNode;
}) {
  useOwnWindowBlock(overlayRef, isBlocking);
  return children;
}

/** Notes the popover's opener while it is on the page, for focus as it leaves (UIC-PRIMITIVES-3.7, 3.8). */
function PopoverOpening({ isExiting }: { isExiting: boolean }) {
  const container = useUNSAFE_PortalContext().getContainer?.();
  useOpenerRecovery(container);
  useOpenerGuard(container, isExiting);
  return null;
}

/**
 * Whether a press or focus on an element closes the popover, never for a shadow host that holds the
 * trigger (UIC-PORTAL-1.8): seen from the page, focus on a trigger in a shadow root sits on its host.
 */
function useOutsideDismissal(props: PopoverProps): (element: Element) => boolean {
  const context = useSlottedContext(PopoverContext, props.slot);
  const triggerRef = props.triggerRef ?? context?.triggerRef;
  const shouldClose = props.shouldCloseOnInteractOutside ?? context?.shouldCloseOnInteractOutside;
  return (element) => {
    const trigger = triggerRef?.current;
    if (trigger && element.shadowRoot && containsComposed(element, trigger)) return false;
    return shouldClose?.(element) ?? true;
  };
}

/**
 * React Aria's `Popover`, adapted (UIC-PRIMITIVES-3.3, 3.4, 3.5, 3.10 and 3.12): it stays inside a custom
 * boundary on a scrolled page, keeps its place under CSS `zoom` and in another window's scrolled document, takes no
 * press once closed, and leaves the page when its exit is cancelled. It blocks the window it is in
 * (UIC-PORTAL-1.7) and has its focus back after a `Suspense` fallback (UIC-PRIMITIVES-3.14).
 */
export function Popover({
  ref,
  boundaryElement,
  render,
  ...props
}: PopoverProps & RefAttributes<HTMLElement>): ReactElement {
  const boundary = useMemo(
    () => (boundaryElement ? toScrolledBoundary(boundaryElement) : undefined),
    [boundaryElement],
  );
  const isNonModal = useSlottedContext(PopoverContext, props.slot)?.isNonModal ?? false;
  // The group React Aria renders a popover and its submenus in, which stay reachable together.
  const groupRef = useRef<Element | null>(null);
  const setGroup = useCallback((popover: HTMLElement | null) => {
    groupRef.current = popover?.parentElement ?? null;
  }, []);
  // eslint-disable-next-line react-hooks/refs -- `BlockedWindow` reads the ref in an effect only
  return createElement(AriaPopover, {
    ...props,
    ref: useMergedRefs(keepPlacedOverlay, setGroup, ref),
    boundaryElement: boundary,
    shouldCloseOnInteractOutside: useOutsideDismissal(props),
    // While it fades out, a closed panel takes no presses or focus (browsers also leave inert
    // content out of the accessibility tree), so a second click cannot act on it again.
    render: (domProps, state) => {
      const surface = { ...domProps, inert: state.isExiting || undefined };
      return createElement(
        Fragment,
        null,
        createElement(PopoverOpening, { isExiting: state.isExiting }),
        createElement(
          BlockedWindow,
          {
            overlayRef: groupRef,
            isBlocking: !(props.isNonModal ?? isNonModal) && !state.isExiting,
          },
          render ? render(surface, state) : createElement('div', surface),
        ),
      );
    },
  });
}

/**
 * React Aria's `ModalOverlay`, which leaves the page when its exit is cancelled (UIC-PRIMITIVES-3.10),
 * blocks the window it is in (UIC-PORTAL-1.7) and has its focus back after a `Suspense` fallback
 * (UIC-PRIMITIVES-3.14).
 */
export function ModalOverlay({
  ref,
  render,
  ...props
}: ModalOverlayProps & RefAttributes<HTMLDivElement>): ReactElement {
  const overlayRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/refs -- `BlockedWindow` reads the ref in an effect only
  return createElement(AriaModalOverlay, {
    ...props,
    ref: useMergedRefs(keepOverlay, overlayRef, ref),
    render: (domProps, state) =>
      createElement(
        BlockedWindow,

        { overlayRef, isBlocking: state.state.isOpen },
        render ? render(domProps, state) : createElement('div', domProps),
      ),
  });
}

/** React Aria's `Modal`, whose cancelled exit ends as its overlay's does (UIC-PRIMITIVES-3.10). */
export function Modal({
  ref,
  ...props
}: ModalOverlayProps & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaModal, {
    ...props,
    ref: useMergedRefs(settleCancelledAnimations, ref),
  });
}

/**
 * React Aria's `Tooltip`, which keeps its place under CSS `zoom` and leaves the page when its exit
 * is cancelled (UIC-PRIMITIVES-3.5 and 3.10).
 */
export function Tooltip({
  ref,
  ...props
}: TooltipProps & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaTooltip, {
    ...props,
    ref: useMergedRefs(keepOverlayPlacement, settleCancelledAnimations, ref),
  });
}

/** React Aria's `OverlayArrow`, which keeps its place under CSS `zoom` (UIC-PRIMITIVES-3.5). */
export function OverlayArrow({
  ref,
  ...props
}: OverlayArrowProps & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaOverlayArrow, {
    ...props,
    ref: useMergedRefs(keepArrowPlacement, ref),
  });
}

/** React Aria's `useOverlayPosition`, whose overlay keeps its place under CSS `zoom`. */
export function useOverlayPosition(
  options: AriaPositionProps,
): ReturnType<typeof useAriaOverlayPosition> {
  const { overlayRef, arrowRef, isOpen } = options;
  // Declared before the positioning, so its first write is corrected too.
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const [overlay, arrow] = [overlayRef.current, arrowRef?.current];
    const stopOverlay = isHTMLElement(overlay) ? keepOverlayPlacement(overlay) : undefined;
    const stopArrow = isHTMLElement(arrow) ? keepArrowPlacement(arrow) : undefined;
    return () => {
      stopOverlay?.();
      stopArrow?.();
    };
  }, [overlayRef, arrowRef, isOpen]);
  return useAriaOverlayPosition(options);
}
