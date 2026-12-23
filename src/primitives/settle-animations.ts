import { getOwnerWindow } from '../utils/owner-window.js';

/** Makes the animation's `finished` settle when the animation is cancelled, as well as at its end. */
function resolveWhenCancelled(animation: Animation): Animation {
  if (!Object.hasOwn(animation, 'finished')) {
    const finished = animation.finished.catch(() => animation);
    Object.defineProperty(animation, 'finished', { configurable: true, value: finished });
  }
  return animation;
}

/**
 * A callback ref that makes a cancelled animation of an overlay count as ended for React Aria. React
 * Aria 3.53 waits for the overlay's animations before it unmounts it, and drops that last step when
 * one is cancelled (its rule stopped applying, or the element was hidden), which leaves the closed
 * overlay on the page.
 */
export function settleCancelledAnimations(element: HTMLElement | null): void {
  if (!element || typeof element.getAnimations !== 'function') return;
  const { Element } = getOwnerWindow(element);
  element.getAnimations = (options) =>
    Element.prototype.getAnimations.call(element, options).map(resolveWhenCancelled);
}
