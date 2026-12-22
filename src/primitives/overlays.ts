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
  type PopoverProps,
  Tooltip as AriaTooltip,
  type TooltipProps,
} from 'react-aria-components';
import { isHTMLElement } from '../utils/is-element.js';
import { useOpenerRecovery } from '../utils/opener-recovery.js';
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

/** Notes the popover's opener while it is on the page, for focus as it leaves (UIC-PRIMITIVES-3.7). */
function PopoverOpening() {
  useOpenerRecovery(useUNSAFE_PortalContext().getContainer?.());
  return null;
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
    // While it fades out, a closed panel takes no presses or focus (browsers also leave inert
    // content out of the accessibility tree), so a second click cannot act on it again.
    render: (domProps, state) => {
      const surface = { ...domProps, inert: state.isExiting || undefined };
      return createElement(
        Fragment,
        null,
        createElement(PopoverOpening),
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
