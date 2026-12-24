// Which elements Tab reaches, for components that move focus or manage tab stops by hand.

import { isHTMLElement } from './is-element.js';
import { getOwnerWindow } from './owner-window.js';
import { getRenderedParent } from './rendered-parent.js';

const editingSelector =
  '[contenteditable=""], [contenteditable="true" i], [contenteditable="plaintext-only" i]';

/** Elements that can join the tab order. */
export const tabbableSelector = [
  'a[href]',
  'area[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'iframe',
  'summary',
  'audio[controls]',
  'video[controls]',
  editingSelector,
  '[tabindex]',
].join(', ');

/** Rendered visibility for engines without checkVisibility; no layout-size assumptions. */
export function isVisible(element: HTMLElement): boolean {
  const owner = getOwnerWindow(element);
  const style = owner.getComputedStyle(element);
  // Visibility is inherited, but descendants may explicitly restore it.
  if (style.visibility === 'hidden' || style.visibility === 'collapse') return false;
  if (style.display === 'contents') return false;
  let child: Element = element;
  for (let node: Element | null = element; node; node = getRenderedParent(node)) {
    const currentStyle = owner.getComputedStyle(node);
    if (currentStyle.display === 'none') return false;
    if (node === element) continue;
    // These hide contents, not the container's own box or its first summary.
    if (currentStyle.contentVisibility === 'hidden') return false;
    if (node.matches('details:not([open])') && node.querySelector(':scope > summary') !== child) {
      return false;
    }
    child = node;
  }
  return true;
}

/** An editing host is a native tab stop even where the tabIndex property reports -1. */
function isEditingHost(element: HTMLElement): boolean {
  if (element.hasAttribute('tabindex') || !element.matches(editingSelector)) return false;
  const ancestor = element.parentElement?.closest(
    `${editingSelector}, [contenteditable="false" i]`,
  );
  return !ancestor?.matches(editingSelector);
}

/** Whether Tab reaches `element`: in the tab order, enabled, rendered and not hidden or inert. */
export function isTabbable(element: HTMLElement): boolean {
  if ((element.tabIndex < 0 && !isEditingHost(element)) || element.matches(':disabled'))
    return false;
  for (let node: Element | null = element; node; node = getRenderedParent(node)) {
    if (node.hasAttribute('inert') || node.hasAttribute('hidden')) return false;
  }
  return typeof element.checkVisibility === 'function'
    ? element.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })
    : isVisible(element);
}

/** The elements inside `root` that Tab reaches, in document order. */
export function listTabbables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(tabbableSelector)].filter(isTabbable);
}
