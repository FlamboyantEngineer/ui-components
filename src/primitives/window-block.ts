'use client';

import { type RefObject, useEffect } from 'react';
import { ariaHideOutside } from 'react-aria/private/overlays/ariaHideOutside';
import { hold, type Holds } from '../utils/hold.js';
import { getOwnerWindow } from '../utils/owner-window.js';

// React Aria hides and locks the script's own document around an open overlay. An overlay in a
// same-origin frame or a popup window blocks the document it is in as well.

/** React Aria leaves an element with this attribute, and what holds it, visible around an overlay. */
const visibleAttribute = 'data-react-aria-top-layer';

const scrollLocks: Holds<Element> = new WeakMap();
const shownFrames: Holds<Element> = new WeakMap();

/** Stops the page of `root` from scrolling, leaving room for its scroll bar. */
function lockScrolling(root: HTMLElement): () => void {
  const { overflow, scrollbarGutter } = root.style;
  const hasScrollBar = getOwnerWindow(root).innerWidth > root.clientWidth;
  // eslint-disable-next-line ui/no-static-inline-style -- the page is the host's; React Aria locks its own this way
  if (hasScrollBar) root.style.scrollbarGutter = 'stable';
  // eslint-disable-next-line ui/no-static-inline-style -- as above
  root.style.overflow = 'hidden';
  return () => Object.assign(root.style, { overflow, scrollbarGutter });
}

/** Keeps the frame an overlay is in visible while React Aria hides the page around the frame. */
function keepFrameVisible(frame: Element): () => void {
  if (frame.hasAttribute(visibleAttribute)) return () => {};
  frame.setAttribute(visibleAttribute, '');
  return () => frame.removeAttribute(visibleAttribute);
}

/** Hides and locks the page around `overlay` in its own document, when that is not the script's. */
function blockOwnWindow(overlay: Element): (() => void) | undefined {
  const { ownerDocument } = overlay;
  if (ownerDocument === document) return undefined;
  const { body, documentElement } = ownerDocument;
  const frame = getOwnerWindow(overlay).frameElement;
  const undo = [
    ariaHideOutside([overlay], { root: body, shouldUseInert: true }),
    hold(scrollLocks, documentElement, () => lockScrolling(documentElement)),
    frame ? hold(shownFrames, frame, () => keepFrameVisible(frame)) : undefined,
  ];
  return () => undo.forEach((release) => release?.());
}

/**
 * Blocks the page around the open overlay `findOverlay` gives in the frame or popup window it is in,
 * as React Aria does in the script's own (UIC-PORTAL-1.7). Called before React Aria's own effects run,
 * so that they find the frame marked as visible.
 */
export function useOwnWindowBlock(
  overlayRef: RefObject<Element | null>,
  isBlocking: boolean,
): void {
  useEffect(() => {
    const overlay = overlayRef.current;
    return isBlocking && overlay ? blockOwnWindow(overlay) : undefined;
  }, [overlayRef, isBlocking]);
}
