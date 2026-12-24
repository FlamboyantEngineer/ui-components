import { isHTMLElement } from './is-element.js';
import { getRenderedParent } from './rendered-parent.js';

const scrollingOverflow = /(auto|scroll|overlay)/;

function isScrollContainer(element: HTMLElement): boolean {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  const scrollsY =
    scrollingOverflow.test(style?.overflowY ?? '') &&
    element.scrollHeight > element.clientHeight + 1;
  const scrollsX =
    scrollingOverflow.test(style?.overflowX ?? '') && element.scrollWidth > element.clientWidth + 1;
  return scrollsY || scrollsX;
}

/**
 * The nearest ancestor of `element` that scrolls (overflow `auto`, `scroll` or `overlay` with content
 * larger than its box) in the rendered tree, through slots and shadow hosts, below the body. `skip`
 * passes over ancestors that must not bound an overlay, such as a one-line scrolling strip. Returns
 * null when the page itself is the boundary.
 */
export function findOverlayScrollContainer(
  element: Element | null | undefined,
  options: { skip?: ((ancestor: HTMLElement) => boolean) | undefined } = {},
): HTMLElement | null {
  let current = element && getRenderedParent(element);
  for (; current; current = getRenderedParent(current)) {
    const { documentElement, body } = current.ownerDocument;
    if (current === documentElement || current === body) return null;
    if (!isHTMLElement(current) || options.skip?.(current)) continue;
    if (isScrollContainer(current)) return current;
  }
  return null;
}
