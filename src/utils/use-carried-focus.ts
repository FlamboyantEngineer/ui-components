'use client';

import { useLayoutEffect, useRef } from 'react';
import { isFocused, isFocusLost } from './focus-target.js';
import { isElement, isNode } from './is-element.js';

/** How many frames a fresh collection may take to draw the item that held focus. */
const REFOCUS_FRAMES = 10;

/**
 * Focuses the item with `key` once the collection renders it (a virtual layout renders its items
 * after measuring), without scrolling: the carried scroll offset already places the view. Stops
 * when focus lands anywhere first, or after a few frames. Returns a function that stops waiting.
 */
function refocusItem(collection: HTMLElement, key: string): () => void {
  const owner = collection.ownerDocument;
  const view = owner.defaultView;
  const attempt = () => {
    if (!isFocusLost(owner)) return true;
    const item = collection.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    item?.focus({ preventScroll: true });
    return item !== null;
  };
  if (attempt() || !view) return () => undefined;
  let frame = 0;
  let frames = 0;
  const observer = new MutationObserver(() => {
    if (attempt()) stop();
  });
  const stop = () => {
    observer.disconnect();
    view.cancelAnimationFrame(frame);
    owner.removeEventListener('focusin', stop, true);
  };
  const tick = () => {
    frames += 1;
    if (frames >= REFOCUS_FRAMES) stop();
    else frame = view.requestAnimationFrame(tick);
  };
  observer.observe(collection, { childList: true, subtree: true });
  owner.addEventListener('focusin', stop, true);
  frame = view.requestAnimationFrame(tick);
  return stop;
}

/**
 * Keeps focus on the same item when a collection mounts afresh for another `mode` (a layout, or
 * virtualized or not): the item that held focus, if focus had not moved elsewhere, takes it
 * again. Returns the ref for the collection's root, whose items carry `data-key`.
 */
export function useCarriedFocus<E extends HTMLElement>(mode: string) {
  const collectionRef = useRef<E>(null);
  const focusedKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    const collection = collectionRef.current;
    if (!collection) return undefined;
    const key = focusedKey.current;
    const stopRefocus = key === null ? undefined : refocusItem(collection, key);
    const onFocusIn = (event: FocusEvent) => {
      const target = isElement(event.target) ? event.target : null;
      focusedKey.current = target?.closest('[data-key]')?.getAttribute('data-key') ?? null;
    };
    // Focus moved elsewhere names where it went. Focus that goes nowhere either left with its item
    // (the item is gone, or the window lost focus and the item is still the active element), which
    // keeps the key, or went to the page because the reader pressed on blank content, which drops it.
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (isNode(next)) {
        if (!collection.contains(next)) focusedKey.current = null;
        return;
      }
      const left = isElement(event.target) ? event.target : null;
      const leftKey = focusedKey.current;
      queueMicrotask(() => {
        const moved = left?.isConnected && !isFocused(left);
        if (moved && focusedKey.current === leftKey) {
          focusedKey.current = null;
        }
      });
    };
    collection.addEventListener('focusin', onFocusIn);
    collection.addEventListener('focusout', onFocusOut);
    return () => {
      stopRefocus?.();
      collection.removeEventListener('focusin', onFocusIn);
      collection.removeEventListener('focusout', onFocusOut);
    };
  }, [mode]);
  return collectionRef;
}
