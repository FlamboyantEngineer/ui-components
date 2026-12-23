'use client';

import { useEditorEffect, useEditorEventListener } from '@handlewithcare/react-prosemirror';
import { useState } from 'react';

/**
 * Whether the document has focus, for the chrome that shows only then. Focus that moves to what
 * `isKept` accepts, such as the chrome's own controls, counts as still there.
 */
export function useEditorFocus(isKept?: (target: EventTarget | null) => boolean): boolean {
  const [hasFocus, setFocus] = useState(false);
  // A document focused as it mounts, as a dialog focuses it, had its focus event before this
  // listened.
  useEditorEffect((view) => {
    if (view.hasFocus()) setFocus(true);
  }, []);
  useEditorEventListener('focus', () => (setFocus(true), false));
  useEditorEventListener('blur', (_view, event) => {
    if (!isKept?.(event.relatedTarget)) setFocus(false);
    return false;
  });
  return hasFocus;
}
