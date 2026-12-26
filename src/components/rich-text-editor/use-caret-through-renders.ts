'use client';

import { useEditorEffect, useEditorEventCallback } from '@handlewithcare/react-prosemirror';
import type { EditorState } from 'prosemirror-state';
import { useLayoutEffect, useRef } from 'react';
import { keepCaretMove } from './dom-selection-sync.js';

/**
 * Keeps a caret move through a render that commits before the browser reports the move
 * (UIC-RICH-TEXT-EDITOR-3.5). The view writes its state's selection to the page on every commit,
 * and the browser reports a move in a task of its own: a render in between, such as the host's,
 * would put the caret back for good. So before each commit that changes neither the document nor
 * the selection, the move of a caret key the engine has not heard of is taken into the state. Used
 * by a component inside the editor, whose layout effects run before the view commits.
 */
export function useCaretThroughRenders(): void {
  // The state of the last commit, once the view exists.
  const committed = useRef<EditorState | null>(null);
  const isMounted = useRef(false);
  const keep = useEditorEventCallback((view) => {
    const last = committed.current;
    const { state } = view;
    committed.current = state;
    if (last?.doc === state.doc) keepCaretMove(view, !last.selection.eq(state.selection));
  });
  useLayoutEffect(() => {
    if (isMounted.current) keep();
  });
  // The view goes with its effects, as when an `Activity` hides the editor, and a new one comes.
  useEditorEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
}
