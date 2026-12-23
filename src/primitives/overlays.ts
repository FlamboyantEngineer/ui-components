'use client';

// Dialogs, modals, popovers, sheets, tooltips, previews and toasts.

import {
  createElement,
  Fragment,
  type ReactElement,
  type RefAttributes,
  useLayoutEffect,
  useMemo,
} from 'react';
import {
  type AriaPositionProps,
  useOverlayPosition as useAriaOverlayPosition,
  useUNSAFE_PortalContext,
} from 'react-aria';
import {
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
import { useOpenerGuard, useOpenerRecovery } from '../utils/opener-recovery.js';
import { toScrolledBoundary } from '../utils/overlay-boundary.js';
import { useMergedRefs } from '../utils/use-merged-refs.js';
import { keepZoomedPlacement } from '../utils/zoomed-placement.js';

export {
  UNSAFE_PortalProvider,
  useInteractOutside,
  useModalOverlay,
  useOverlayTrigger,
  usePreviewTrigger,
  useTooltipTrigger,
} from 'react-aria';
export type {
  Placement,
  QueuedToast,
  ToastState,
  TooltipTriggerState,
} from 'react-aria-components';
export {
  Dialog,
  DialogContext,
  DialogTrigger,
  Modal,
  ModalOverlay,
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
 * React Aria's `Popover`, adapted (UIC-PRIMITIVES-3.3, 3.4 and 3.5): it stays inside a custom
 * boundary on a scrolled page, keeps its place under CSS `zoom`, and takes no press once closed.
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
  return createElement(AriaPopover, {
    ...props,
    ref: useMergedRefs(keepZoomedPlacement, ref),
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
        render ? render(surface, state) : createElement('div', surface),
      );
    },
  });
}

/** React Aria's `Tooltip`, which keeps its place under CSS `zoom` (UIC-PRIMITIVES-3.5). */
export function Tooltip({
  ref,
  ...props
}: TooltipProps & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaTooltip, { ...props, ref: useMergedRefs(keepZoomedPlacement, ref) });
}

/** React Aria's `OverlayArrow`, which keeps its place under CSS `zoom` (UIC-PRIMITIVES-3.5). */
export function OverlayArrow({
  ref,
  ...props
}: OverlayArrowProps & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaOverlayArrow, {
    ...props,
    ref: useMergedRefs(keepZoomedPlacement, ref),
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
    const cleanups = [overlayRef, arrowRef].map((ref) =>
      isHTMLElement(ref?.current) ? keepZoomedPlacement(ref.current) : undefined,
    );
    return () => {
      for (const cleanup of cleanups) cleanup?.();
    };
  }, [overlayRef, arrowRef, isOpen]);
  return useAriaOverlayPosition(options);
}
