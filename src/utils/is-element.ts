// Node type checks that hold for nodes of any window. `instanceof HTMLElement` holds only for
// elements of the script's own window, so it fails for an element in a same-origin frame or a popup
// window that a portal host renders into.

const htmlNamespace = 'http://www.w3.org/1999/xhtml';

/** Whether a value is a DOM node, from any window. */
export function isNode(value: unknown): value is Node {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Partial<Node>).nodeType === 'number' &&
    typeof (value as Partial<Node>).nodeName === 'string'
  );
}

/** Whether a value is an element, from any window. */
export function isElement(value: unknown): value is Element {
  return isNode(value) && value.nodeType === 1;
}

/** Whether a value is an HTML element, from any window, and with `tag`, one of that tag. */
export function isHTMLElement<K extends keyof HTMLElementTagNameMap>(
  value: unknown,
  tag: K,
): value is HTMLElementTagNameMap[K];
export function isHTMLElement(value: unknown): value is HTMLElement;
export function isHTMLElement(value: unknown, tag?: string): value is HTMLElement {
  return (
    isElement(value) &&
    value.namespaceURI === htmlNamespace &&
    (tag === undefined || value.localName === tag)
  );
}

/** Whether a node is a text node, from any window. */
export function isText(node: Node): node is Text {
  return node.nodeType === 3;
}

/** Whether a node is a document, from any window. */
export function isDocument(node: Node): node is Document {
  return node.nodeType === 9;
}

/** Whether a node is a shadow root, from any window. */
export function isShadowRoot(node: Node): node is ShadowRoot {
  return node.nodeType === 11 && 'host' in node;
}

/** `target` when it is a node of any window, otherwise null: an event target narrowed for `contains`. */
export function nodeOf(target: EventTarget | null): Node | null {
  // oxlint-disable-next-line quality/no-known-value-widening -- isNode is the boundary check and takes any value.
  return isNode(target) ? target : null;
}

/** Whether an event React hands an element came from inside it, not from a portal it renders. */
export function isFromWithin<E extends { currentTarget: Element; target: EventTarget }>(
  event: E,
): event is E & { target: Element } {
  return isElement(event.target) && event.currentTarget.contains(event.target);
}
