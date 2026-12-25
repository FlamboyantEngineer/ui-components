// Moving an element a component keeps mounted from one holder in the page to another.

import { isElement } from './is-element.js';

/** The scroll positions within `element`, as a function that puts them back after a move. */
export function readScrollPositions(element: HTMLElement): () => void {
  const scrolled = [...element.querySelectorAll('*')].flatMap((node) => {
    const { scrollTop, scrollLeft } = node;
    return scrollTop === 0 && scrollLeft === 0 ? [] : [{ node, scrollTop, scrollLeft }];
  });
  return () => {
    for (const { node, scrollTop, scrollLeft } of scrolled) {
      node.scrollTop = scrollTop;
      node.scrollLeft = scrollLeft;
    }
  };
}

/**
 * Remembers where each scroller within `element` was last scrolled to, as a function that puts those
 * positions back. A hidden scroller reads as unscrolled and takes no position, so it keeps its own
 * for a later call, whatever moves happened meanwhile.
 */
export function trackScrollPositions(element: HTMLElement): () => void {
  const positions = new Map<Element, { top: number; left: number }>();
  const isShown = (node: Element) => node.getClientRects().length > 0;
  element.addEventListener(
    'scroll',
    ({ target }) => {
      if (!isElement(target) || !isShown(target)) return;
      positions.set(target, { top: target.scrollTop, left: target.scrollLeft });
    },
    { capture: true, passive: true },
  );
  return () => {
    for (const [node, { top, left }] of positions) {
      if (!element.contains(node)) positions.delete(node);
      else if (isShown(node)) {
        node.scrollTop = top;
        node.scrollLeft = left;
      }
    }
  };
}

/** Moves `element` to the end of `holder`: with `moveBefore`, which keeps frames and media going. */
export function moveInto(holder: Element, element: HTMLElement): void {
  const isInPlace =
    element.isConnected &&
    holder.isConnected &&
    holder.ownerDocument === element.ownerDocument &&
    typeof holder.moveBefore === 'function';
  if (isInPlace) holder.moveBefore(element, null);
  else holder.append(element);
}
