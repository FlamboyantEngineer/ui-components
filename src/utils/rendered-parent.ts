import { isShadowRoot } from './is-element.js';

/** The element a node is rendered in: the slot it is assigned to, its parent, or its shadow host. */
export function getRenderedParent(element: Element): Element | null {
  const parent = element.parentNode;
  return (
    element.assignedSlot ??
    element.parentElement ??
    (parent && isShadowRoot(parent) ? parent.host : null)
  );
}
