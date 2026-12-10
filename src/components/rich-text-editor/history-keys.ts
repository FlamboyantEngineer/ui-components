// History shortcuts shared by the ProseMirror editors (RichTextEditor, the rich MessageComposer).

import { redo, undo } from 'prosemirror-history';
import type { Command } from 'prosemirror-state';

/**
 * Redo that keeps its key with nothing to redo. With Caps Lock on, the browser reports Ctrl+Shift+Z
 * as a lower-case `z` with Shift held, and prosemirror-keymap hands a Shift binding that declines
 * to the same key without Shift, which is undo.
 */
const redoKeepingKey: Command = (state, dispatch, view) => {
  redo(state, dispatch, view);
  return true;
};

/** The history keys, by ProseMirror key name: `Mod-z` undoes, `Shift-Mod-z` and `Mod-y` redo. */
export const historyKeys = {
  'Mod-z': undo,
  'Shift-Mod-z': redoKeepingKey,
  'Mod-y': redo,
} satisfies Readonly<Record<string, Command>>;
