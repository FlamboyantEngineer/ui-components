'use client';

import { type RefObject, useLayoutEffect } from 'react';
import { isFocused } from './focus-target.js';

/**
 * Gives focus back to `ref` after a key step that redraws or moves it: once a commit finds a
 * request `isMine` accepts, it takes the request and focuses the element.
 */
export function useRefocusRequest<T>(
  ref: RefObject<HTMLElement | null>,
  requestRef: RefObject<T | null>,
  isMine: (pending: T) => boolean,
) {
  useLayoutEffect(() => {
    const pending = requestRef.current;
    if (pending === null || !isMine(pending)) return;
    requestRef.current = null;
    if (ref.current && !isFocused(ref.current)) ref.current.focus();
  });
}
