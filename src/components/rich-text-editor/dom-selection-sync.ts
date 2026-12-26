// The engine's selection brought up to date with the browser's before an edit reads it.

import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** The text positions of the browser's selection in the view, or `null` when it is elsewhere. */
function readDomSelection(view: EditorView): { anchor: number; head: number } | null {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the view's root is a document or a shadow root, and both read the selection
  const selection = (view.root as Document).getSelection();
  const { anchorNode, focusNode } = selection ?? {};
  if (!selection || !anchorNode || !focusNode) return null;
  if (!view.dom.contains(anchorNode) || !view.dom.contains(focusNode)) return null;
  try {
    return {
      anchor: view.posAtDOM(anchorNode, selection.anchorOffset),
      head: view.posAtDOM(focusNode, selection.focusOffset),
    };
  } catch {
    return null;
  }
}

/**
 * Takes the browser's text selection into the engine when they differ. The view can record a
 * caret move as seen while it commits a render, so the move never reaches the state and the next
 * typed text, key or paste would land at the old place (UIC-RICH-TEXT-EDITOR-3.5). Leaves node
 * selections and compositions alone. Returns `false` so the event goes on to its usual handling.
 */
function syncDomSelection(view: EditorView): false {
  if (!view.hasFocus()) return false;
  return takeDomSelection(view);
}

/** Takes the browser's text selection into the engine, whether or not the view has focus. */
export function takeDomSelection(view: EditorView): false {
  const { selection } = view.state;
  if (view.composing || !(selection instanceof TextSelection)) return false;
  const dom = readDomSelection(view);
  if (!dom || (dom.anchor === selection.anchor && dom.head === selection.head)) return false;
  const { doc } = view.state;
  const next = TextSelection.between(doc.resolve(dom.anchor), doc.resolve(dom.head));
  if (!next.eq(selection)) view.dispatch(view.state.tr.setSelection(next));
  return false;
}

/** The keys that move the caret by themselves. */
const caretKeys = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

/** The views whose caret a key is moving, until the engine hears where to. */
const movingCarets = new WeakSet<EditorView>();

/** Reads the selection before a key acts, and notes a key that is about to move the caret. */
function noteKey(view: EditorView, event: KeyboardEvent): false {
  syncDomSelection(view);
  if (caretKeys.has(event.key)) movingCarets.add(view);
  else movingCarets.delete(view);
  return false;
}

/** Reads the selection as focus leaves, where a caret key's move no longer waits to be heard. */
function leave(view: EditorView): false {
  movingCarets.delete(view);
  return takeDomSelection(view);
}

/** Whether a caret key's move may still be unheard of: the editor holds focus and composes nothing. */
function awaitsCaretMove(view: EditorView): boolean {
  return movingCarets.has(view) && !view.composing && view.hasFocus();
}

/**
 * Takes the move of a caret key the engine has not heard of into its state, in an update React
 * renders after the commit it is called from: the view is about to write its state's selection
 * over the browser's (see `useCaretThroughRenders`). A commit whose selection is new
 * (`hasNewSelection`) is the engine hearing of a move, after which none is awaited. Only a key's
 * move is kept: where the browser puts the caret as focus enters, the state's selection stands.
 */
export function keepCaretMove(view: EditorView, hasNewSelection: boolean): void {
  if (hasNewSelection) movingCarets.delete(view);
  const { selection, doc } = view.state;
  if (!awaitsCaretMove(view) || !(selection instanceof TextSelection)) return;
  const dom = readDomSelection(view);
  if (!dom || (dom.anchor === selection.anchor && dom.head === selection.head)) return;
  movingCarets.delete(view);
  const next = TextSelection.between(doc.resolve(dom.anchor), doc.resolve(dom.head));
  // `async` has the view apply the selection without flushing React, which is committing now.
  if (!next.eq(selection)) view.dispatch(view.state.tr.setSelection(next).setMeta('async', true));
}

/**
 * The DOM events before which an editor reads the browser's selection into its state. On `blur`
 * focus has already left, and the view ignores selection changes that arrive after it, so the
 * caret a last arrow key moved is read there too: an insertion from outside lands where the reader
 * left the caret.
 */
export const domSelectionEvents = {
  blur: leave,
  keydown: noteKey,
  beforeinput: syncDomSelection,
  paste: syncDomSelection,
  cut: syncDomSelection,
  drop: syncDomSelection,
};
