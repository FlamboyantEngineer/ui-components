import { containsComposed, containsFocus, getComposedActiveElement } from './composed-focus.js';
import { isHTMLElement } from './is-element.js';
import { getOwnerWindow } from './owner-window.js';

/** What held focus: an element, and for an item of a collection the collection and the item's key. */
interface HeldFocus {
  element: HTMLElement;
  collection: HTMLElement | null;
  itemKey: string | undefined;
}

/** What held focus in an overlay when React last took its refs away. */
const focusedBefore = new WeakMap<Element, HeldFocus>();

function readHeldFocus(overlay: HTMLElement): HeldFocus | null {
  const element = getComposedActiveElement(overlay);
  if (!isHTMLElement(element) || !containsComposed(overlay, element)) return null;
  const itemKey = element.dataset['key'];
  const collection = element.parentElement?.closest<HTMLElement>('[data-collection][role]') ?? null;
  return { element, collection, itemKey };
}

/** The element to focus: the one that held it, or the item drawn anew for the same key. */
function findHeldElement({ element, collection, itemKey }: HeldFocus): HTMLElement {
  if (element.isConnected || !collection || itemKey === undefined) return element;
  const items = collection.querySelectorAll<HTMLElement>('[data-key]');
  return [...items].find((item) => item.dataset['key'] === itemKey) ?? collection;
}

/**
 * A callback ref that gives an overlay its focus back when it returns from a `Suspense` fallback
 * (UIC-PRIMITIVES-3.14). While something beside it loads, React hides the overlay, so it loses
 * focus, and detaches its refs; the overlay then comes back open with no focus in it.
 */
export function keepOverlayFocus(overlay: HTMLElement | null): (() => void) | undefined {
  if (!overlay) return undefined;
  const view = getOwnerWindow(overlay);
  const held = focusedBefore.get(overlay);
  focusedBefore.delete(overlay);
  // A frame later, after React Aria has given focus back to the opener of the hidden overlay.
  const frame = held
    ? view.requestAnimationFrame(() => {
        const isLeaving = overlay.hasAttribute('data-exiting');
        if (!isLeaving && !containsFocus(overlay))
          findHeldElement(held).focus({ preventScroll: true });
      })
    : undefined;
  return () => {
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    const focus = readHeldFocus(overlay);
    if (focus) focusedBefore.set(overlay, focus);
  };
}
