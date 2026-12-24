import { isShadowRoot } from '../../utils/is-element.js';
import { getOwnerWindow } from '../../utils/owner-window.js';

interface Clip {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The element's parent, crossing out of a shadow root to its host. */
function parentOf(element: Element): Element | null {
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return isShadowRoot(root) ? root.host : null;
}

/** Whether the element clips its content on either axis: it scrolls or hides overflow. */
function clipsContent(element: Element): boolean {
  const { overflow, overflowX, overflowY } = getOwnerWindow(element).getComputedStyle(element);
  return /auto|scroll|hidden|clip/.test(`${overflow} ${overflowX} ${overflowY}`);
}

/** `clip` narrowed to the inside of the element's box, without its scrollbars. */
function narrow(clip: Clip, element: Element): Clip {
  const box = element.getBoundingClientRect();
  const left = box.left + element.clientLeft;
  const top = box.top + element.clientTop;
  return {
    top: Math.max(clip.top, top),
    left: Math.max(clip.left, left),
    bottom: Math.min(clip.bottom, top + element.clientHeight),
    right: Math.min(clip.right, left + element.clientWidth),
  };
}

/**
 * Whether any of `box`, in the viewport, can be seen from `element`: it meets the viewport and the
 * inside of every ancestor of `element` (the element too) that scrolls or clips its overflow. A box
 * of no width or height counts on the clip's edge.
 */
export function isBoxInView(element: Element, box: DOMRectReadOnly): boolean {
  const view = getOwnerWindow(element);
  let clip: Clip = { top: 0, left: 0, bottom: view.innerHeight, right: view.innerWidth };
  for (let at: Element | null = element; at; at = parentOf(at)) {
    if (at !== at.ownerDocument.documentElement && clipsContent(at)) clip = narrow(clip, at);
  }
  return (
    box.bottom >= clip.top &&
    box.top <= clip.bottom &&
    box.right >= clip.left &&
    box.left <= clip.right
  );
}
