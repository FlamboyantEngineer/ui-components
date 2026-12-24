'use client';

import { type RefObject, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { getOwnerDocument } from '../../utils/owner-window.js';

interface HintEscapeOptions {
  isOpen: boolean;
  close: () => void;
  /** An element in the document whose keys close the hint. */
  ref: RefObject<Element | null> | undefined;
}

/**
 * Closes an open hint on Escape without consuming the key, so a field, menu or dialog around it
 * still applies its own Escape. An Escape that belongs to an input method's composition, or that
 * something already handled, is left alone.
 */
export function useHintEscape({ isOpen, close, ref }: HintEscapeOptions): void {
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const owner = getOwnerDocument(ref?.current);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || isComposingKey(event)) return;
      // Closing synchronously takes React Aria's capture listener away before the key reaches it.
      flushSync(close);
    };
    owner.addEventListener('keydown', onKeyDown, true);
    return () => owner.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, close, ref]);
}
