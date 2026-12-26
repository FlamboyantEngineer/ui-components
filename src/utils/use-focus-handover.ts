'use client';

// Hands keyboard focus on when a control that held it leaves the page with its own press: Load
// more on the last page, Retry once the message sends, Resolve moving into a menu. Shared by the
// components whose own press removes the control.

import { type RefCallback, useCallback, useLayoutEffect, useRef } from 'react';
import {
  containsComposed,
  getComposedActiveElement,
  isFocusableElement,
  isFocusLost,
} from './focus-target.js';
import { getRenderedParent } from './rendered-parent.js';
import { useLatest } from './use-latest.js';

/** Where a control that left with focus was: its tree and the elements around it, inner first. */
interface Departure {
  element: Element;
  root: Node;
  ancestors: Element[];
}

function listAncestors(element: Element): Element[] {
  const ancestors: Element[] = [];
  for (let at = getRenderedParent(element); at; at = getRenderedParent(at)) ancestors.push(at);
  return ancestors;
}

/** `element` given a script-only tab stop where it has none, to hold focus a control left with. */
export function toFocusHolder(element: Element | null): HTMLElement | null {
  if (!isFocusableElement(element)) return null;
  if (!element.hasAttribute('tabindex')) element.tabIndex = -1;
  return element;
}

/**
 * A ref for a control that may leave the page while it holds focus. When the commit that removes
 * it left focus on the page (the body of its document), focus moves to what `fallback` picks,
 * given the nearest element around the control that is still on the page (a part that left with
 * it is skipped) and the control that left; focus the reader took elsewhere first stays where it is.
 * Give the ref to the control, and call the hook in a component that stays mounted when it goes.
 */
export function useFocusHandover<T extends Element>(
  fallback: (
    parent: Element | null,
    left: Element,
  ) => (Element & HTMLOrSVGElement) | null | undefined,
): RefCallback<T> {
  const latestFallback = useLatest(fallback);
  const departure = useRef<Departure | null>(null);
  const ref = useCallback((element: T | null) => {
    if (!element) return undefined;
    // React detaches a removed element's ref before taking the element out of the document.
    return () => {
      const root = element.getRootNode();
      const active = getComposedActiveElement(root);
      if (active && containsComposed(element, active))
        departure.current = { element, root, ancestors: listAncestors(element) };
    };
  }, []);
  // Every commit: whatever update removed the control, its layout effects run after the removal.
  useLayoutEffect(() => {
    const left = departure.current;
    if (!left) return;
    departure.current = null;
    if (!isFocusLost(left.root)) return;
    const kept = left.ancestors.find((ancestor) => ancestor.isConnected) ?? null;
    const target = latestFallback.current(kept, left.element);
    if (target?.isConnected) target.focus();
  });
  return ref;
}
