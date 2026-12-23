'use client';

import { useEditorEffect } from '@handlewithcare/react-prosemirror';
import { useCallback, useRef } from 'react';
import { isFocusLost } from '../../utils/composed-focus.js';

/**
 * Gives the document back the focus it had before its view was made, as when a dialog focuses it
 * as it opens: making the view takes the element's attributes off for a moment, and the browser
 * drops focus from an element that cannot hold it. Returns the document's focus handler.
 */
export function useEarlyFocus(): () => void {
  // Whether the document took focus while it had no view; null once it has one.
  const isFocusedEarly = useRef<boolean | null>(false);
  useEditorEffect((view) => {
    // Focus that went anywhere else meanwhile stays there.
    if (isFocusedEarly.current && isFocusLost(view.dom)) view.focus();
    isFocusedEarly.current = null;
  }, []);
  return useCallback(() => {
    if (isFocusedEarly.current === false) isFocusedEarly.current = true;
  }, []);
}
