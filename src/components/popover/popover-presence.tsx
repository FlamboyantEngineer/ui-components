'use client';

import { type RefObject, useContext, useLayoutEffect, useState } from 'react';
import { useLoadingBoundary } from '../../core/loading-boundary.js';
import { useOverlayRegistration } from '../../core/overlay-presence.js';
import {
  OverlayTriggerStateContext,
  PopoverContext,
  useSlottedContext,
} from '../../primitives/index.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { useNestedOverlay } from '../../utils/nested-overlays.js';
import { useLatest } from '../../utils/use-latest.js';

interface PopoverPresenceProps {
  /** The popover's own open state, when it has one; otherwise its trigger's state decides. */
  isOpen?: boolean | undefined;
  /** The element a controlled popover is placed against, shared by every copy of it. */
  triggerRef?: RefObject<Element | null> | undefined;
  /** Closes a popover with its own open state; otherwise its trigger's state closes it. */
  onClose?: (() => void) | undefined;
  /**
   * Whether a press in a floating dialog around it closes it, asked with the element pressed, never
   * its anchor. Defaults to true; false for a list that closes with its field's focus.
   */
  closesOnPress?: boolean | ((target: Element) => boolean) | undefined;
  /** Whether Escape pressed in a floating dialog around it is its own. Defaults to true. */
  holdsEscape?: boolean | undefined;
}

/**
 * Counts the popover rendered next to it as an open interactive overlay: every library overlay a
 * reader works in (menus, field popups and popovers) renders one just before its popover, with the
 * popover's `isOpen` and `triggerRef`. It reads the open state as the popover does: its own
 * `isOpen`, else its trigger's. React Aria renders a collection's content twice, once hidden: both
 * copies share one registration. A hover hint or a contextual toolbar renders none.
 *
 * It joins the overlays open inside an enclosing dialog, which a floating one closes on a press.
 *
 * It also closes the popover while the content it was opened from is suspended by a loading
 * boundary (`LoadingRegion`, `Skeleton`), first handing focus in the popover to the boundary, which
 * returns it to the trigger once the content is available again.
 */
export function PopoverPresence({
  isOpen,
  triggerRef,
  onClose,
  closesOnPress = true,
  holdsEscape = true,
}: PopoverPresenceProps) {
  const triggerState = useContext(OverlayTriggerStateContext);
  const popover = useSlottedContext(PopoverContext);
  const [own] = useState(() => ({}));
  const isControlled = isOpen !== undefined || !triggerState;
  const isShown = isControlled ? (isOpen ?? false) : triggerState.isOpen;
  const token = isControlled ? (triggerRef ?? own) : triggerState;
  useOverlayRegistration(isShown, token);
  const { isSuspended, holdFocus } = useLoadingBoundary();
  const close = useLatest(() => (isControlled ? onClose?.() : triggerState.close()));
  const anchorRef = useLatest(triggerRef ?? popover?.triggerRef);
  useNestedOverlay(isShown, {
    token,
    close: () => close.current(),
    holdsEscape,
    closesOnPress: (target) => {
      if (anchorRef.current?.current?.contains(target)) return false;
      return typeof closesOnPress === 'function' ? closesOnPress(target) : closesOnPress;
    },
  });
  // A layout effect closes the popover before the reader can act in it again.
  useLayoutEffect(() => {
    if (!isSuspended || !isShown) return;
    const anchor = anchorRef.current?.current;
    holdFocus(isHTMLElement(anchor) ? anchor : null);
    close.current();
  }, [isSuspended, isShown, holdFocus, close, anchorRef]);
  return null;
}
