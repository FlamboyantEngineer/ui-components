'use client';

import { type RefObject, useEffect, useRef } from 'react';
import { findFormOwner } from './form-owner.js';
import { getTreeRoot } from './owner-window.js';
import { useLatest } from './use-latest.js';

/** What a control does around a native reset besides applying it. */
export interface NativeResetOptions {
  /** Runs as the reset starts, before any listener on the form sees it. */
  onStart?: (() => void) | undefined;
  /** Runs once every listener has seen a reset one of them cancelled. */
  onCancel?: (() => void) | undefined;
}

interface NativeResetListener extends NativeResetOptions {
  setHeld: (held: boolean) => void;
  onReset: () => void;
}

/**
 * Holds changes while the listeners for resets of the current owner run, then applies an accepted
 * reset once. A later cancelled attempt cannot undo a native reset that already took effect.
 */
export function listenForNativeReset(
  element: Element,
  getForm: () => HTMLFormElement | null,
  handlers: NativeResetListener,
): (() => void) | undefined {
  const view = element.ownerDocument.defaultView;
  if (!view) return undefined;
  // A reset does not leave a shadow root. Watch the element's tree and resolve its form each time.
  const root = getTreeRoot(element);
  const pending: Event[] = [];
  let timer: number | undefined;
  const onEvent = (event: Event) => {
    if (event.target !== getForm()) return;
    pending.push(event);
    if (pending.length > 1) return;
    timer = view.setTimeout(() => {
      const accepted = pending.some((attempt) => !attempt.defaultPrevented);
      pending.length = 0;
      if (!accepted) handlers.onCancel?.();
      handlers.setHeld(pending.length > 0);
      if (accepted) handlers.onReset();
    }, 0);
    handlers.setHeld(true);
    handlers.onStart?.();
  };
  root.addEventListener('reset', onEvent, true);
  return () => {
    view.clearTimeout(timer);
    root.removeEventListener('reset', onEvent, true);
    handlers.setHeld(false);
  };
}

/**
 * Runs `onReset` after a native reset of the form `ref`'s element takes part in (a reset button or
 * `form.reset()`), once every listener has seen the reset, and not for one a listener cancelled
 * with `preventDefault`. The form is the one the element takes part in when the reset happens, so a
 * control whose `form` attribute or enclosing form changes resets with its new owner only, and a
 * native control whose `form` names no form resets with none. Returns whether a reset is under way,
 * from the capture phase of the element's tree (its shadow root, else its document) until then, so a
 * control can hold the changes React Aria makes on the form's own reset listener, which runs before
 * a cancelling one.
 */
export function useNativeReset(
  ref: RefObject<Element | null>,
  onReset: () => void,
  options: NativeResetOptions = {},
): () => boolean {
  const latest = useLatest({ onReset, ...options });
  const isResetting = useRef(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    return listenForNativeReset(element, () => (ref.current ? findFormOwner(ref.current) : null), {
      setHeld: (held) => {
        isResetting.current = held;
      },
      onStart: () => latest.current.onStart?.(),
      onCancel: () => latest.current.onCancel?.(),
      onReset: () => latest.current.onReset(),
    });
  }, [ref, latest]);
  return () => isResetting.current;
}
