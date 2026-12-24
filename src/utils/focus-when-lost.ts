import { isFocusLost } from './composed-focus.js';
import { getOwnerWindow } from './owner-window.js';

/**
 * Focuses what `find` returns once a closing menu has given focus back, if focus then fell to the
 * body, as it does when the element the menu gives it back to was removed. `near` is an element of
 * the same document.
 */
export function focusWhenLost(near: HTMLElement, find: () => HTMLElement | null) {
  const view = getOwnerWindow(near);
  view.requestAnimationFrame(() =>
    view.requestAnimationFrame(() => {
      if (isFocusLost(near)) find()?.focus();
    }),
  );
}
