// Narrows a node a test found to the element type it expects, failing with a readable message
// instead of asserting the type. Elements from other frames count: the check uses the node's own
// window.

/** `node` as an HTML element; throws when it is missing or not one. */
export function htmlElement(node: Node | null | undefined): HTMLElement {
  const view = node?.ownerDocument?.defaultView;
  if (!node || !view || !(node instanceof view.HTMLElement)) {
    throw new Error(`Expected an HTML element, found ${node ? node.nodeName : String(node)}.`);
  }
  return node;
}
