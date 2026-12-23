'use client';

import { useLayoutEffect } from 'react';

// The open popovers that hide the page behind them. Nothing in their markup says so: React Aria
// marks the page as hidden, not the popover as modal.
const holders = new WeakSet<Element>();

/** Whether `element` is an open popover that holds the page and is not leaving. */
export function isPageHolder(element: Element): boolean {
  return holders.has(element) && !element.hasAttribute('data-exiting');
}

/** Marks the popover `element` as holding the page while `isHolding`. */
export function usePageHolder(element: Element | null, isHolding: boolean): void {
  useLayoutEffect(() => {
    if (!element || !isHolding) return undefined;
    holders.add(element);
    return () => {
      holders.delete(element);
    };
  }, [element, isHolding]);
}
