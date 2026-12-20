'use client';

// Keys and focus of the comment composer (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-1).

import { type FocusEvent, type KeyboardEvent, useState } from 'react';
import { containsFocus, getComposedActiveElement } from '../../utils/composed-focus.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isHTMLElement } from '../../utils/is-element.js';

/** Whether a key press is the submit chord, Ctrl+Enter or Command+Enter. */
function isSubmitChord(event: KeyboardEvent): boolean {
  return event.key === 'Enter' && (event.ctrlKey || event.metaKey);
}

/**
 * Submits on the chord, and cancels on Escape while there is something to cancel. A key that
 * belongs to an input method composition is left to the input method and the surface around.
 */
export function handleComposerKey(
  event: KeyboardEvent,
  actions: { submit: () => void; canCancel: boolean },
  cancel: () => void,
) {
  if (isComposingKey(event.nativeEvent)) return;
  if (isSubmitChord(event)) {
    event.preventDefault();
    actions.submit();
  } else if (event.key === 'Escape' && actions.canCancel) {
    event.preventDefault();
    event.stopPropagation();
    cancel();
  }
}

/**
 * Whether focus is in the composer: it enters, or leaves for somewhere outside it, when `onLeave`
 * runs.
 */
export function useFocusWithin(onLeave: () => void) {
  const [isFocused, setIsFocused] = useState(false);
  return {
    isFocused,
    focusHandlers: {
      onFocus: () => setIsFocused(true),
      onBlur: (event: FocusEvent<HTMLDivElement>) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setIsFocused(false);
        onLeave();
      },
    },
  };
}

/** Takes focus out of the composer, so a composer with `actionsOnFocus` folds its actions away. */
export function leaveComposer(root: HTMLElement | null) {
  if (!root || !containsFocus(root)) return;
  const active = getComposedActiveElement(root);
  if (isHTMLElement(active)) active.blur();
}
