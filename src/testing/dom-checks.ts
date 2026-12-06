// The testing entry loads only its own modules and the DOM Testing Library, so these checks are its own.

const htmlNamespace = 'http://www.w3.org/1999/xhtml';

function isHTMLElement(element: Element): element is HTMLElement {
  return element.namespaceURI === htmlNamespace;
}

/** Whether a node is a shadow root, from any window. */
export function isShadowRoot(node: Node): node is ShadowRoot {
  return node.nodeType === 11 && 'host' in node;
}

/** `element` as an HTML element, for queries that take one; throws for an SVG or MathML element. */
export function htmlElementOf(element: Element): HTMLElement {
  if (!isHTMLElement(element)) {
    throw new Error(`Expected an HTML element, found <${element.localName}>.`);
  }
  return element;
}
