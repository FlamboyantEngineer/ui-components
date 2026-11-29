'use client';

import { useCallback, useRef } from 'react';
import { containsFocus } from './composed-focus.js';
import { useLatest } from './use-latest.js';

export interface FocusHandback {
  /** Asks for the hand-back when the overlay returns focus to its trigger. */
  request: () => void;
  /** For the trigger, or an element around it. */
  ref: (element: HTMLElement | null) => (() => void) | undefined;
}

/**
 * Hands focus on to an editor after a choice in a menu, select or popover. A closing overlay can
 * return focus in a later frame. A new input or focus moving elsewhere takes precedence.
 */
export function useFocusHandback(focus: () => void): FocusHandback {
  const trigger = useRef<HTMLElement | null>(null);
  const pending = useRef<AbortController | null>(null);
  const latestFocus = useLatest(focus);
  const ref = useCallback((element: HTMLElement | null) => {
    trigger.current = element;
    if (!element) return undefined;
    return () => {
      trigger.current = null;
      pending.current?.abort();
    };
  }, []);
  const request = useCallback(() => {
    pending.current?.abort();
    const element = trigger.current;
    if (!element) return;
    const controller = new AbortController();
    pending.current = controller;
    const cancel = () => controller.abort();
    const options = { capture: true, signal: controller.signal };
    const onFocus = (event: Event) => {
      // Focus may fall to the page between the menu leaving and its trigger taking focus.
      if (event.target !== element.ownerDocument.body && !containsFocus(element)) cancel();
    };
    // A toolbar may focus its current button as it receives focus. Let its trigger handle the
    // return before the editor takes it, so the toolbar cannot move it back to the button.
    element.addEventListener(
      'focusin',
      () => {
        cancel();
        latestFocus.current();
      },
      { signal: controller.signal },
    );
    for (const root of new Set([element.ownerDocument, element.getRootNode()])) {
      root.addEventListener('focusin', onFocus, options);
      root.addEventListener('pointerdown', cancel, options);
      root.addEventListener('keydown', cancel, options);
    }
  }, [latestFocus]);
  return { request, ref };
}
