'use client';

// Dialogs, modals, popovers, sheets, tooltips, previews and toasts.

import { createElement, type ReactElement, type RefAttributes, useMemo } from 'react';
import { Popover as AriaPopover, type PopoverProps } from 'react-aria-components';
import { toScrolledBoundary } from '../utils/overlay-boundary.js';

export {
  UNSAFE_PortalProvider,
  useInteractOutside,
  useModalOverlay,
  useOverlayPosition,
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
  OverlayArrow,
  OverlayTriggerStateContext,
  PopoverContext,
  Sheet,
  SheetBackdrop,
  SheetContent,
  SheetOverlay,
  SheetTrigger,
  Tooltip,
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

/**
 * React Aria's `Popover`, adapted (UIC-PRIMITIVES-3.3 and 3.4): it stays inside a custom
 * boundary on a scrolled page, and takes no press once closed.
 */
export function Popover({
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
    boundaryElement: boundary,
    // While it fades out, a closed panel takes no presses or focus (browsers also leave inert
    // content out of the accessibility tree), so a second click cannot act on it again.
    render: (domProps, state) => {
      const surface = { ...domProps, inert: state.isExiting || undefined };
      return render ? render(surface, state) : createElement('div', surface);
    },
  });
}
