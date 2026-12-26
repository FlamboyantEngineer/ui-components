'use client';

// Focus targets a caller names (`initialFocus`, `finalFocus`) and returning focus to one when a
// focus-managing container leaves the page. Shared by Dialog and FocusScope.

import { type RefObject, useLayoutEffect, useRef } from 'react';
import { containsComposed, getComposedActiveElement, isFocusLost } from './composed-focus.js';
import { isElement, isShadowRoot } from './is-element.js';
import { getOwnerDocument } from './owner-window.js';
import { getRenderedParent } from './rendered-parent.js';

export {
  containsComposed,
  containsFocus,
  getComposedActiveElement,
  getDeepActiveElement,
  isFocused,
  isFocusLost,
} from './composed-focus.js';
import { useLatest } from './use-latest.js';

/** An element to focus: a ref, or a function asked for the element when focus moves. */
export type FocusTarget = RefObject<HTMLElement | null> | (() => HTMLElement | null | undefined);

interface FocusReturnOptions {
  /** The container whose removal returns focus. */
  containerRef: RefObject<HTMLElement | null>;
  /** The caller's choice of where focus goes when the container leaves the page. */
  finalFocus?: FocusTarget | undefined;
  /**
   * Where focus goes when the caller chose nothing, asked when the container leaves; nothing (or
   * `null`) leaves it to React Aria.
   */
  fallback?: (() => Element | null) | undefined;
}

/**
 * The control that stands in for `element` once it is gone: the one whose `aria-controls` names
 * `element` or a container around it, as a menu button names its menu. Read while `element` is in
 * the page, through the shadow roots around it.
 */
export function findControllingElement(element: Element | null): HTMLElement | null {
  for (let node = element; node; node = getRenderedParent(node)) {
    const root = node.getRootNode();
    const control = node.id
      ? findControlOf(node, isShadowRoot(root) ? root : getOwnerDocument(node))
      : null;
    if (control) return control;
  }
  return null;
}

/** The focusable control in `root`, outside `node`, whose `aria-controls` names `node`. */
function findControlOf(node: Element, root: Document | ShadowRoot): HTMLElement | null {
  for (const control of root.querySelectorAll('[aria-controls]')) {
    const ids = control.getAttribute('aria-controls')?.split(/\s+/) ?? [];
    if (ids.includes(node.id) && isFocusableElement(control) && !node.contains(control))
      return control;
  }
  return null;
}

/** Whether a value is an element that takes focus (an HTML or SVG element), from any window. */
export function isFocusableElement(value: unknown): value is HTMLElement {
  return isElement(value) && typeof (value as Partial<HTMLElement>).focus === 'function';
}

/** The element a focus target names now, if it is still in the document. */
export function resolveFocusTarget(target: FocusTarget | undefined): HTMLElement | null {
  const element = typeof target === 'function' ? target() : target?.current;
  return element?.isConnected ? element : null;
}

/**
 * When the container leaves the page, or the component closes a container that stays, moves focus
 * to `finalFocus`, else to `fallback`, provided focus was still inside the container, read through
 * open shadow roots, or on the body of the container's own document (a frame's, for a root mounted
 * in one), so a reader who moved elsewhere keeps their place. It runs while the container is removed, before React Aria's own
 * restoration, which then stands down.
 */
export function useFocusReturn({ containerRef, finalFocus, fallback }: FocusReturnOptions) {
  const optionsRef = useLatest({ finalFocus, fallback });
  // The return waiting for its commit; Strict Mode's rehearsed unmount of an open one is dropped.
  const returning = useRef<object | null>(null);
  useLayoutEffect(() => {
    returning.current = null;
    const container = containerRef.current;
    const owner = container?.ownerDocument ?? document;
    // The tree the container lives in, read before the container leaves it.
    const root = container?.getRootNode() ?? owner;
    return () => {
      const active = getComposedActiveElement(root);
      if (!isFocusLost(owner) && !(container && containsComposed(container, active))) return;
      // A frame keeps its focused element while the page around it holds focus; that is not ours.
      if (owner.defaultView?.frameElement && !owner.hasFocus()) return;
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the latest targets are the ones to use, not those of the render that ran the effect
      const { finalFocus: chosen, fallback } = optionsRef.current;
      const opener = fallback?.() ?? null;
      const target =
        resolveFocusTarget(chosen) ??
        (isFocusableElement(opener) && opener.isConnected ? opener : null);
      if (!target) return;
      // A container that stays mounted (a retained dialog) is still in the document while React
      // commits, and React puts focus back on the element it had; move it once the commit is done.
      if (!container?.isConnected) {
        target.focus();
        return;
      }
      const token = {};
      returning.current = token;
      queueMicrotask(() => {
        if (returning.current === token) target.focus();
      });
    };
  }, [containerRef, optionsRef]);
}
