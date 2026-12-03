import { isShadowRoot } from './is-element.js';

/** The element's parent in the rendered tree, including assigned slots and shadow hosts. */
export function getRenderedParent(element: Element): Element | null {
  return (
    element.assignedSlot ??
    element.parentElement ??
    (element.parentNode && isShadowRoot(element.parentNode) ? element.parentNode.host : null)
  );
}
