'use client';

// Keeps keyboard focus inside a component when an update hides or removes the element holding it.
// Shared by Card, Navigation Rail, Outline, Dock Panel, Relation Columns, Diagram Canvas and Carousel.

import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { containsComposed, getComposedActiveElement, isFocusLost } from './focus-target.js';
import { isElement, isNode } from './is-element.js';
import { useLatest } from './use-latest.js';

/**
 * A subtree an update hid: `hidden` or `inert`, or `aria-hidden`, which a collapsing disclosure
 * sets at once while its `hidden` waits for the closing animation.
 */
const hiddenSubtree = '[hidden], [inert], [aria-hidden="true"]';

/** Whether `element` left the page or sits in a hidden subtree. */
export function isHiddenOrGone(element: Element): boolean {
  return !element.isConnected || element.closest(hiddenSubtree) !== null;
}

/**
 * Whether `element` left the page. For a component whose own edits focus an item while a closing
 * menu or dialog still hides the page behind it: that item keeps the focus it was given.
 */
export function isGone(element: Element): boolean {
  return !element.isConnected;
}

/** The nearest hidden subtree around `element`. */
export function closestHiddenSubtree(element: Element): Element | null {
  return element.closest(hiddenSubtree);
}

interface FocusRecoveryOptions {
  /** Whether an element cannot keep focus; hidden or removed by default. */
  isUnavailable?: (element: Element) => boolean;
  preventScroll?: boolean;
}

type RecoveryTarget = HTMLElement | null | undefined;

/**
 * Follows the element holding focus inside `rootRef`. After a commit where `isUnavailable` says
 * that element cannot keep focus (hidden or removed by default), focuses the element `recover`
 * picks for it, provided focus has stayed on it or fallen to the body. `recover` also gets what the
 * commit before had as `committed`, such as the items that say where the lost one was.
 */
export function useFocusRecovery<C>(
  rootRef: RefObject<Element | null>,
  recover: (lost: Element, previous: C) => RecoveryTarget,
  options: FocusRecoveryOptions & { committed: C },
): void;
export function useFocusRecovery(
  rootRef: RefObject<Element | null>,
  recover: (lost: Element) => RecoveryTarget,
  options?: FocusRecoveryOptions,
): void;
export function useFocusRecovery<C>(
  rootRef: RefObject<Element | null>,
  recover: (lost: Element, previous?: C) => RecoveryTarget,
  {
    isUnavailable = isHiddenOrGone,
    preventScroll = false,
    committed,
  }: FocusRecoveryOptions & { committed?: C } = {},
): void {
  const held = useRef<{ target: Element; opener: Element | null } | null>(null);
  const latestRecover = useLatest(recover);
  const previous = useRef(committed);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const onFocusIn = (event: Event) => {
      const target = isElement(event.target) ? event.target : null;
      // A local portal puts the popover inside this root, but its focus scope owns the return.
      // Check on entry, while the focused element still has its ancestors.
      const popover = target?.closest('.ui-popover');
      const opener =
        popover && popover !== root && root.contains(popover)
          ? (held.current?.opener ?? held.current?.target ?? null)
          : null;
      held.current = target ? { target, opener } : null;
    };
    const onFocusOut = (event: Event) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- this listener is added for focusout, which browsers send as a FocusEvent
      const next = (event as FocusEvent).relatedTarget;
      if (isNode(next) && containsComposed(root, next)) return;
      const { target } = event;
      if (next !== null || !isElement(target)) {
        held.current = null;
        return;
      }
      // Focus with no new target can mean a press on nothing focusable or a commit made the
      // element unavailable. Wait for that commit to check before forgetting it.
      queueMicrotask(() => {
        if (held.current?.target === target && !isUnavailable(target)) held.current = null;
      });
    };
    root.addEventListener('focusin', onFocusIn);
    root.addEventListener('focusout', onFocusOut);
    return () => {
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
    };
  }, [rootRef, isUnavailable]);
  // An update anywhere in the component can make the focused element unavailable.
  useLayoutEffect(() => {
    const lost = held.current?.target;
    const root = rootRef.current;
    if (!lost || !root || !isUnavailable(lost)) return;
    const active = getComposedActiveElement(root);
    if (!isFocusLost(root) && !(active && containsComposed(lost, active))) {
      held.current = null;
      return;
    }
    // If the opener disappeared with the popover, normal recovery still applies.
    if (held.current?.opener && !isUnavailable(held.current.opener)) {
      held.current = null;
      return;
    }
    const target = latestRecover.current(lost, previous.current);
    held.current = null;
    target?.focus({ preventScroll });
  });
  // After the recovery, which compares this commit with the one before.
  useLayoutEffect(() => {
    previous.current = committed;
  });
}
