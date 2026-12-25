import { isFocused } from './composed-focus.js';
import { isShadowRoot } from './is-element.js';
import { getOwnerDocument, getTreeRoot } from './owner-window.js';

/** The text a reader has selected. */
interface TextSelection {
  range: Range;
  text: string;
  /** The selection began at the start of the range. */
  isForward: boolean;
}

interface SelectingRoot {
  getSelection: () => Selection | null;
}

/** Chromium answers for a selection inside a shadow root on the root itself. */
function answersForItself(root: Node): root is Node & SelectingRoot {
  return 'getSelection' in root && typeof root.getSelection === 'function';
}

/** The range selected inside `root`, as the standard reads it where a root does not answer. */
function readComposedRange(root: ShadowRoot, selection: Selection): Range | null {
  if (typeof selection.getComposedRanges !== 'function') return null;
  const [place] = selection.getComposedRanges({ shadowRoots: [root] });
  if (!place || place.collapsed) return null;
  const range = root.ownerDocument.createRange();
  range.setStart(place.startContainer, place.startOffset);
  range.setEnd(place.endContainer, place.endOffset);
  return range;
}

function toTextSelection(selection: Selection, range: Range): TextSelection {
  const { anchorNode, anchorOffset } = selection;
  const isForward = anchorNode === range.startContainer && anchorOffset === range.startOffset;
  return { range, text: selection.toString(), isForward };
}

/**
 * What the reader has selected in the tree `node` is in, or `null` when nothing is: a document
 * answers for a selection inside a shadow root with an empty place in its body (UIC-PORTAL-1.8).
 */
export function readTextSelection(node: Node): TextSelection | null {
  const root = getTreeRoot(node);
  if (isShadowRoot(root) && !answersForItself(root)) {
    const selection = root.ownerDocument.getSelection();
    const range = selection && readComposedRange(root, selection);
    if (!range) return null;
    return { range, text: range.toString(), isForward: selection.direction !== 'backward' };
  }
  const selection = answersForItself(root) ? root.getSelection() : null;
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  return toTextSelection(selection, selection.getRangeAt(0));
}

/** Whether the reader's selection covers some of `element`. */
export function hasTextSelectionIn(element: Element): boolean {
  return readTextSelection(element)?.range.intersectsNode(element) ?? false;
}

/** Whether the reader's selection began inside `element`, as after dragging across its text. */
export function startedTextSelectionIn(element: Element): boolean {
  const selection = readTextSelection(element);
  if (!selection) return false;
  const { range, isForward } = selection;
  return element.contains(isForward ? range.startContainer : range.endContainer);
}

/** Drops the selection of `node`'s document, wherever in it the reader selected. */
export function clearTextSelection(node: Node): void {
  getOwnerDocument(node).getSelection()?.removeAllRanges();
}

/**
 * Calls `onMove` when the caret of a text field in a shadow root may have moved, and returns the
 * cleanup. React reports `onSelect` only for the element its document calls active, which is the
 * host there. In a document it calls nothing: `onSelect` comes.
 */
export function followShadowedCaret(field: Element | null, onMove: () => void): () => void {
  const root = field ? getTreeRoot(field) : null;
  const stop = new AbortController();
  if (field && root && isShadowRoot(root)) {
    const onEvent = () => {
      if (isFocused(field)) onMove();
    };
    for (const type of ['selectionchange', 'select', 'keyup', 'pointerup', 'focusin'])
      root.addEventListener(type, onEvent, { signal: stop.signal });
  }
  return () => stop.abort();
}
