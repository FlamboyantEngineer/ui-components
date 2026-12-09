'use client';

import {
  type FocusEvent,
  type PointerEvent as ReactPointerEvent,
  useLayoutEffect,
  useRef,
} from 'react';
import { getComposedActiveElement } from '../../utils/composed-focus.js';
import { isElement } from '../../utils/is-element.js';
import { useLatest } from '../../utils/use-latest.js';

/** Whether the element is a button that opens a menu or another popup. */
function isPopupButton(element: Element): boolean {
  const popup = element.getAttribute('aria-haspopup');
  if (popup === null || popup === 'false') return false;
  return element.tagName === 'BUTTON' || element.getAttribute('role') === 'button';
}

/**
 * Whether focus entering an entry makes its annotation current: focus on the entry or a control in
 * it, but not on a button that opens a menu or another popup (so a card's menu opens without the
 * card moving), and not inside a popup it rendered elsewhere in the document. A text box that
 * offers completions is not such a button: focus in it activates the entry.
 */
function isActivatingFocus(event: FocusEvent<HTMLElement>): boolean {
  const target = event.target;
  if (!isElement(target) || !event.currentTarget.contains(target)) return false;
  return target === event.currentTarget || !isPopupButton(target);
}

/**
 * Focus handlers for the margin that call `onLeave` once focus has left it, its popups included,
 * when `isEnabled`. Focus moving between two of its elements, or into a popup it rendered
 * elsewhere, reaches the margin's focus handler before the check runs.
 */
export function useLeaveFocus(isEnabled: boolean, onLeave: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const leave = useLatest(onLeave);
  useLayoutEffect(() => () => clearTimeout(timer.current), [isEnabled]);
  return {
    onFocus: () => clearTimeout(timer.current),
    onBlur: () => {
      if (!isEnabled) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => leave.current(), 0);
    },
  };
}

/** A pointer press in an entry: whether focus it brought waits to activate, and how to end it. */
interface EntryPress {
  isActivating: boolean;
  end: () => void;
}

/**
 * Starts following a primary press in `entry` until it is released or cancelled, then, after the
 * release's click has run, calls `onEnd`.
 */
function followPress(entry: HTMLElement, onEnd: () => void): () => void {
  const view = entry.ownerDocument.defaultView;
  if (!view) return () => undefined;
  let timer: number | undefined;
  const release = () => {
    stopListening();
    // The click a release brings is dispatched with it, before the next task.
    timer = view.setTimeout(onEnd, 0);
  };
  const stopListening = () => {
    view.removeEventListener('pointerup', release, true);
    view.removeEventListener('pointercancel', release, true);
  };
  view.addEventListener('pointerup', release, true);
  view.addEventListener('pointercancel', release, true);
  return () => {
    stopListening();
    view.clearTimeout(timer);
  };
}

/**
 * An entry's focus and press handlers: focus moving into it makes its annotation current
 * (`isActivatingFocus`), at once from the keyboard, but after the press is released and its click
 * has run when a pointer press brought it, and then only while focus is still in the entry. So the
 * first press on a control of an inactive card acts on that control before the cards are laid out
 * again around the newly current one, which would move the control from under the pointer.
 */
export function useEntryActivation(onActivate: () => void) {
  const activate = useLatest(onActivate);
  const press = useRef<EntryPress | null>(null);
  useLayoutEffect(() => () => press.current?.end(), []);
  return {
    // Before the control pressed takes focus, as a press's own handler may give it.
    onPointerDownCapture: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      press.current?.end();
      const entry = event.currentTarget;
      const current: EntryPress = { isActivating: false, end: () => undefined };
      current.end = followPress(entry, () => {
        if (press.current === current) press.current = null;
        if (current.isActivating && entry.contains(getComposedActiveElement(entry))) {
          activate.current();
        }
      });
      press.current = current;
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (!isActivatingFocus(event)) return;
      if (press.current) press.current.isActivating = true;
      else activate.current();
    },
  };
}
