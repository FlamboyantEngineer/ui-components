import { hold, type Holds } from './hold.js';
import { isDocument } from './is-element.js';
import { getTreeRoot } from './owner-window.js';

// React Aria 3.53 puts the hidden texts its controls name with `aria-describedby` ("Click to start
// dragging") in the script's document, where an id in a shadow root, a frame or a popup window does
// not reach. Each such tree the library draws in keeps copies of them (UIC-PORTAL-1.7).

type TreeRoot = Document | ShadowRoot;

const described: Holds<TreeRoot> = new WeakMap();

function findDescriptions(): Element[] {
  return [...document.body.children].filter(({ id }) => id.startsWith('react-aria-description-'));
}

function copyDescriptions(root: TreeRoot): () => void {
  const owner = isDocument(root) ? root : root.ownerDocument;
  const copies = owner.createElement('div');
  copies.hidden = true;
  const known = new Set<string>();
  const update = () => {
    const current = findDescriptions();
    if (current.length === known.size && current.every(({ id }) => known.has(id))) return;
    known.clear();
    for (const { id } of current) known.add(id);
    copies.replaceChildren(...current.map((element) => owner.importNode(element, true)));
  };
  update();
  (isDocument(root) ? root.body : root).append(copies);
  const observer = new MutationObserver(update);
  observer.observe(document.body, { childList: true });
  return () => {
    observer.disconnect();
    copies.remove();
  };
}

/**
 * A callback ref that keeps copies of React Aria's descriptions in the tree of `element`, while the
 * element is there, when that tree is not the script's own document.
 */
export function keepOwnDescriptions(element: Element | null): (() => void) | undefined {
  if (!element) return undefined;
  const root = getTreeRoot(element);
  return root === document ? undefined : hold(described, root, () => copyDescriptions(root));
}
