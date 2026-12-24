'use client';

// Focus after an overlay closes, where React Aria's own return cannot place it: the opener was
// disabled or removed by what the reader did in the overlay, or it lives in another window's
// document. Shared by every popover surface (through the primitives' `Popover`) and by Dialog.

import { useLayoutEffect, useRef, useState } from 'react';
import {
  findControllingElement,
  getDeepActiveElement,
  isFocusableElement,
  isFocusLost,
} from './focus-target.js';
import {
  findOwnerDocument,
  getOwnerDocument,
  getOwnerWindow,
  getTreeRoot,
} from './owner-window.js';
import { isTabbable, isVisible, tabbableSelector } from './tabbable.js';

/** Where an overlay was opened from, noted while the opener is still in the page. */
interface Opening {
  /** The element focused at the opening, or the control of the menu it sat in. */
  opener: HTMLElement;
  /** The controls around the opener, the ones after it first, each side from the nearest. */
  neighbours: HTMLElement[];
}

const dialogSelector = '[role="dialog"], [role="alertdialog"]';

/** How many controls to note on each side: enough to pass a removed row's other buttons. */
const NEIGHBOUR_COUNT = 8;

/** The controls after (or before) `start` within `scope`, nearest first. */
function listNearest(start: Element, scope: Node, isForward: boolean): HTMLElement[] {
  const walker = getOwnerDocument(start).createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
  walker.currentNode = start;
  const found: HTMLElement[] = [];
  while (found.length < NEIGHBOUR_COUNT) {
    const node = isForward ? walker.nextNode() : walker.previousNode();
    if (!node) break;
    if (!isFocusableElement(node) || start.contains(node) || node.contains(start)) continue;
    if (node.tabIndex >= 0 && node.matches(tabbableSelector)) found.push(node);
  }
  return found;
}

function readOpening(container: Element | null | undefined): Opening | null {
  const owner = findOwnerDocument(container);
  const focused = owner && getDeepActiveElement(owner);
  if (!focused || isFocusLost(owner)) return null;
  // An opener inside a menu leaves with the menu, whose own control then stands for it.
  const isInMenu = focused.closest('[role="menu"]') !== null;
  const opener = (isInMenu ? findControllingElement(focused) : null) ?? focused;
  if (!isFocusableElement(opener)) return null;
  // A dialog around the opener keeps the focus it lost: its page is out of reach.
  const scope = opener.closest(dialogSelector) ?? getTreeRoot(opener);
  return {
    opener,
    neighbours: [...listNearest(opener, scope, true), ...listNearest(opener, scope, false)],
  };
}

/** Whether the opener cannot take focus back: it is gone, disabled or hidden. */
function isUnusable(opener: HTMLElement): boolean {
  return (
    !opener.isConnected ||
    opener.matches(':disabled') ||
    opener.closest('[inert]') !== null ||
    !isVisible(opener)
  );
}

/** Puts focus that fell to the page back beside the opener, or on an opener React Aria missed. */
function recoverFocus({ opener, neighbours }: Opening): void {
  const owner = opener.ownerDocument;
  if (!isFocusLost(owner)) return;
  // A frame keeps its focused element while the page around it holds focus; that is not ours.
  if (owner.defaultView?.frameElement && !owner.hasFocus()) return;
  if (!isUnusable(opener)) {
    // React Aria reads the opener in the script's own document only.
    if (owner !== findOwnerDocument(null)) opener.focus();
    return;
  }
  for (const neighbour of neighbours) {
    if (!neighbour.isConnected || !isTabbable(neighbour)) continue;
    neighbour.focus();
    if (!isFocusLost(owner)) return;
  }
}

/**
 * Notes the opener of an overlay as the caller first renders, before focus moves in, and once the
 * caller has left the page gives focus a place when React Aria's return found none. `container` is
 * where the overlay renders, whose document the opener is focused in; a `finalFocus` or an element
 * that took focus meanwhile keeps it.
 */
export function useOpenerRecovery(container: Element | null | undefined): void {
  const [opening] = useState(() => readOpening(container));
  const frame = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!opening) return undefined;
    const view = getOwnerWindow(opening.opener);
    // Strict Mode's rehearsed unmount is no closing.
    if (frame.current !== null) view.cancelAnimationFrame(frame.current);
    return () => {
      // React Aria returns focus in the next frame, and the opener may be disabled in a later commit.
      frame.current = view.requestAnimationFrame(() => {
        frame.current = view.requestAnimationFrame(() => recoverFocus(opening));
      });
    };
  }, [opening]);
}

/**
 * Hands the opener focus that the dialog around it takes for itself, until the returned function is
 * called. Half a second after a dialog opens React Aria focuses it again when focus is on the page,
 * as it is while an inner popover closes; focus is then on its way back to the popover's opener. A
 * press in the dialog moves focus as the reader asked.
 */
function guardOpener({ opener }: Opening): () => void {
  const dialog = opener.closest(dialogSelector);
  let isPressed = false;
  const onPress = () => {
    isPressed = true;
  };
  const onFocus = () => {
    if (!isPressed && !isUnusable(opener)) opener.focus();
  };
  // `focus` does not bubble, so only the dialog itself taking focus is heard, not a control in it.
  dialog?.addEventListener('focus', onFocus);
  dialog?.addEventListener('pointerdown', onPress, true);
  return () => {
    dialog?.removeEventListener('focus', onFocus);
    dialog?.removeEventListener('pointerdown', onPress, true);
  };
}

/**
 * Keeps a dialog around the opener of a popover from taking the focus the popover gives back: while
 * it fades out (`isExiting`) and until React Aria returned focus, in the frame after it left.
 */
export function useOpenerGuard(container: Element | null | undefined, isExiting: boolean): void {
  const [opening] = useState(() => readOpening(container));
  useLayoutEffect(
    () => (opening && isExiting ? guardOpener(opening) : undefined),
    [opening, isExiting],
  );
  useLayoutEffect(() => {
    if (!opening) return undefined;
    return () => {
      const release = guardOpener(opening);
      getOwnerWindow(opening.opener).requestAnimationFrame(release);
    };
  }, [opening]);
}
