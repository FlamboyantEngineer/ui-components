'use client';

import { useEditorEventListener } from '@handlewithcare/react-prosemirror';
import { isComposingKey } from '../../utils/is-composing-key.js';

/**
 * Lets an Escape nothing in the editor used go on to the page, so a dialog, drawer or popover around
 * the editor closes on it (UIC-RICH-TEXT-EDITOR-4.4). The engine prevents every Escape, which an
 * overlay reads as used. The engine's plugins still see the key, and one that uses it prevents it.
 * Rendered before the editor's chrome, whose own listeners then come first.
 */
export function EscapePass() {
  useEditorEventListener('keydown', (view, event) => {
    if (event.key !== 'Escape' || isComposingKey(event) || view.composing) return false;
    const isUsed =
      view.editable && view.someProp('handleKeyDown', (handle) => handle(view, event) === true);
    if (isUsed) event.preventDefault();
    return true;
  });
  return null;
}
