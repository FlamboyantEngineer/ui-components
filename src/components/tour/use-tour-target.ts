'use client';

import { type RefObject, useLayoutEffect, useState } from 'react';
import { getOwnerDocument } from '../../utils/owner-window.js';
import { useLatest } from '../../utils/use-latest.js';
import { usePortalContainer } from '../portal/portal.js';

/** The element a step points at: a ref, or a CSS selector looked up when the step shows. */
export type TourTarget = RefObject<Element | null> | string;

/**
 * The target's element, or null when the ref is empty or no element matches the selector, which
 * is looked up in `owner`, the document the tour renders in.
 */
export function resolveTourTarget(
  target: TourTarget | undefined,
  owner: ParentNode = getOwnerDocument(null),
): Element | null {
  if (target === undefined) return null;
  if (typeof target !== 'string') return target.current;
  try {
    return owner.querySelector(target);
  } catch {
    // An invalid selector points at nothing.
    return null;
  }
}

interface ResolvedTarget {
  stepKey: string;
  element: Element | null;
}

/**
 * Looks up the shown step's target once the tour has rendered, and scrolls it into view. Until the
 * first lookup is done, `isResolved` is false, so the popover does not open at a stale place; on a
 * step change the previous target stands in until the lookup, before the page paints, so the
 * popover and its focus scope stay mounted from step to step. While open, the target is looked up
 * again after every commit and document changes, including attributes used by a selector.
 */
export function useTourTarget(target: TourTarget | undefined, isOpen: boolean, stepKey: string) {
  const [resolved, setResolved] = useState<ResolvedTarget | null>(null);
  const container = usePortalContainer();
  const followRef = useLatest(() => {
    const element = resolveTourTarget(target, getOwnerDocument(container));
    setResolved((current) =>
      current?.stepKey === stepKey && current.element === element ? current : { stepKey, element },
    );
  });
  // A ref's element can change in a commit that changes no prop.
  useLayoutEffect(() => {
    if (isOpen) followRef.current();
  });
  const element = resolved?.element ?? null;
  const resolvedStep = resolved?.stepKey;
  useLayoutEffect(() => {
    // The old anchor keeps the overlay mounted, but only the current step's anchor scrolls.
    if (isOpen && resolvedStep === stepKey)
      element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [element, isOpen, resolvedStep, stepKey]);
  const usesSelector = typeof target === 'string';
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const document = getOwnerDocument(container);
    const view = document.defaultView;
    if (typeof view?.MutationObserver !== 'function') return undefined;
    const observer = new view.MutationObserver(() => followRef.current());
    observer.observe(document, { childList: true, subtree: true, attributes: usesSelector });
    return () => observer.disconnect();
  }, [isOpen, container, followRef, usesSelector]);
  return { element, isResolved: isOpen && resolved !== null };
}
