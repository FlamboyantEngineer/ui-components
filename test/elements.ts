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

interface ElementKinds {
  Element: Element;
  HTMLButtonElement: HTMLButtonElement;
  HTMLFormElement: HTMLFormElement;
  HTMLImageElement: HTMLImageElement;
  HTMLInputElement: HTMLInputElement;
  HTMLLabelElement: HTMLLabelElement;
  HTMLLinkElement: HTMLLinkElement;
  HTMLSelectElement: HTMLSelectElement;
  HTMLTextAreaElement: HTMLTextAreaElement;
  SVGElement: SVGElement;
  SVGSVGElement: SVGSVGElement;
  Text: Text;
}

/** `node` as the element `kind` names, from its own window; throws when it is missing or another kind. */
export function elementOf<K extends keyof ElementKinds>(
  node: Node | null | undefined,
  kind: K,
): ElementKinds[K] {
  const view = node?.ownerDocument?.defaultView;
  if (!node || !view || !(node instanceof view[kind])) {
    throw new Error(`Expected ${kind}, found ${node ? node.nodeName : String(node)}.`);
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `instanceof view[kind]` just checked this node is that kind.
  return node as ElementKinds[K];
}

/** Creates an element of `tag` in `parent`'s document and appends it to `parent`. */
export function appendElement<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
): HTMLElementTagNameMap[K] {
  const element = parent.ownerDocument.createElement(tag);
  parent.append(element);
  return element;
}

/** The element a component drew first in `container`; throws when it drew none. */
export function rootOf(container: HTMLElement): HTMLElement {
  return htmlElement(container.firstElementChild);
}

/** The field in `container`, if one is drawn. */
export function fieldOf(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-field');
}
