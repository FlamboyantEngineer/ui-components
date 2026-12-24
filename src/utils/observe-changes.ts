import { getOwnerDocument } from './owner-window.js';

const stopNothing = () => undefined;

/**
 * Calls `onChange` with the mutations `options` names on any of `targets`, all of one document, and
 * returns the function that stops it. The observer comes from the window that draws the targets,
 * which may not be the script's; without a target, or in a window without observers, nothing runs.
 */
export function observeMutations(
  targets: Iterable<Node>,
  options: MutationObserverInit,
  onChange: MutationCallback,
): () => void {
  const nodes = [...targets];
  const View = nodes[0] && getOwnerDocument(nodes[0]).defaultView?.MutationObserver;
  if (!View) return stopNothing;
  const observer = new View(onChange);
  for (const node of nodes) observer.observe(node, options);
  return () => observer.disconnect();
}

/** As `observeMutations`, for changes of the elements' size, each reported once at the start too. */
export function observeSizes(
  elements: Iterable<Element>,
  onResize: ResizeObserverCallback,
): () => void {
  const nodes = [...elements];
  const View = nodes[0] && getOwnerDocument(nodes[0]).defaultView?.ResizeObserver;
  if (!View) return stopNothing;
  const observer = new View(onResize);
  for (const node of nodes) observer.observe(node);
  return () => observer.disconnect();
}
