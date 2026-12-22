'use client';

// A standalone text field keeps the host's source verbatim and projects its tokens as pills.

import { closeHistory } from 'prosemirror-history';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { RefObject } from 'react';
import { isSameMessage, type MessageComposerMessage } from '../composer-message.js';
import { createPlainPaste } from './composer-commands.js';
import { createTextSelection, readTextSelection, replaceDocument } from './composer-edits.js';
import { parseComposerMessage, serializeComposerDocument } from './composer-markdown.js';

export interface PlainField {
  readMessage: (text: string) => MessageComposerMessage;
  resolvePaste?: ((text: string) => string | undefined) | undefined;
  canTrigger?: ((at: number) => boolean) | undefined;
  standInRef?: RefObject<HTMLTextAreaElement | null> | undefined;
  /**
   * Takes the files a paste carries, such as a copied image, instead of its text; whether it took
   * them. Text copied from an application pastes as text even with a picture of it beside.
   */
  pasteFiles?: ((event: ClipboardEvent) => boolean) | undefined;
  /** Hears that the editor exists and takes edits; what it returns runs once that ends. */
  onReady?: (() => () => void) | undefined;
  /** Takes files dropped at a place in the text; whether it took them. */
  dropFiles?: ((files: readonly File[], pos: number) => boolean) | undefined;
}

/**
 * Reconcile tokens inside the local edit. ProseMirror groups appended transactions with the
 * originating change, so undo and redo include the projection and keep earlier edits available.
 */
export function createFieldPlugin(getField: () => PlainField | undefined): Plugin {
  return new Plugin({
    appendTransaction(transactions, _before, state) {
      const field = getField();
      if (!field || !transactions.some((tr) => tr.docChanged)) return null;
      const shown = serializeComposerDocument(state.doc);
      const parsed = field.readMessage(shown.text);
      if (isSameMessage(shown, parsed)) return null;
      const tr = replaceDocument(state.tr, parseComposerMessage(parsed, 'plain'));
      if (!tr.docChanged) return null;
      const reverse = state.selection.anchor > state.selection.head;
      return tr.setSelection(createTextSelection(tr, readTextSelection(state), reverse));
    },
    props: {
      handleDOMEvents: {
        cut(view) {
          // Keep the native clipboard handler, but undo this cut separately from a recent paste.
          view.dispatch(closeHistory(view.state.tr));
          return false;
        },
      },
      clipboardTextSerializer: (slice) => slice.content.textBetween(0, slice.content.size, '\n'),
      handleDrop(view, event) {
        const field = getField();
        const files = Array.from(event.dataTransfer?.files ?? []);
        // A drag from inside the editor moves its own content, not files.
        if (view.dragging || !field?.dropFiles || files.length === 0) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        const pos = at?.pos ?? view.state.selection.from;
        if (!field.dropFiles(files, pos)) return false;
        event.preventDefault();
        return true;
      },
      handlePaste(view, event) {
        if (getField()?.pasteFiles?.(event)) return true;
        const text = event.clipboardData?.getData('text/plain');
        if (!text) return false;
        let resolved: string | undefined;
        try {
          resolved = getField()?.resolvePaste?.(text);
        } catch {
          // A failed host lookup still leaves the reader's original text to paste.
        }
        view.dispatch(closeHistory(createPlainPaste(view.state, resolved ?? text)));
        return true;
      },
    },
  });
}

/** Read at the instant of handoff so a click or edit while the editor mounts is included. */
export function takeFieldSelection(view: EditorView, input: HTMLTextAreaElement) {
  const { selectionStart: start, selectionEnd: end, selectionDirection } = input;
  const selection = createTextSelection(
    view.state,
    { start, end },
    selectionDirection === 'backward',
  );
  view.dispatch(view.state.tr.setSelection(selection));
}
