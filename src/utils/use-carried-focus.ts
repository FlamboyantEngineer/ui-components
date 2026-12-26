'use client';

import { useLayoutEffect, useRef } from 'react';
import { isFocused, isFocusLost } from './focus-target.js';
import { isElement, isHTMLElement, isNode } from './is-element.js';
import { tabbableSelector } from './tabbable.js';

/** How many frames a fresh collection may take to draw the item that held focus. */
const REFOCUS_FRAMES = 10;

/** The item that held focus, and what to focus once a fresh collection draws it. */
interface FocusPlace {
  key: string;
  /** The place of the focused control among the item's own; -1 for the item itself. */
  control: number;
  /** The keys of the items after and before it, nearest first, for an item that is gone. */
  after: readonly string[];
  before: readonly string[];
}

const listControls = (item: Element) => [...item.querySelectorAll<HTMLElement>(tabbableSelector)];

const findItem = (collection: Element, key: string) =>
  collection.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);

const keysOf = (items: Element[]) => items.flatMap((each) => each.getAttribute('data-key') ?? []);

/** Where focus is in `collection`, whose items carry `data-key`. */
function readFocusPlace(target: Element | null): FocusPlace | null {
  const item = target?.closest('[data-key]');
  const key = item?.getAttribute('data-key');
  if (!item || !key || !isHTMLElement(target)) return null;
  const control = item === target ? -1 : listControls(item).indexOf(target);
  return { key, control, after: [], before: [] };
}

/** The place with its neighbours, read from the collection as it was drawn before it left. */
function withNeighbours(collection: Element, place: FocusPlace): FocusPlace {
  // A cell's neighbours are its row's, whichever columns the reader sees.
  const item = findItem(collection, place.key);
  const row = item?.closest('[role="row"][data-key]') ?? item;
  const role = row?.getAttribute('role');
  if (!row || !role) return place;
  const rows = [...collection.querySelectorAll(`[role="${role}"][data-key]`)];
  const at = rows.indexOf(row);
  return {
    ...place,
    after: keysOf(rows.slice(at + 1)),
    before: keysOf(rows.slice(0, at).reverse()),
  };
}

/**
 * The element that takes focus: the control or item that held it, else, once the items on both of
 * its sides are drawn without it (or `isLate`), the item that took its place.
 */
function findFocusTarget(collection: Element, place: FocusPlace, isLate: boolean) {
  const item = findItem(collection, place.key);
  if (item) return listControls(item)[place.control] ?? item;
  const findNearest = (keys: readonly string[]) => {
    for (const key of keys) {
      const nearest = findItem(collection, key);
      if (nearest) return nearest;
    }
    return null;
  };
  const after = findNearest(place.after);
  const before = findNearest(place.before);
  const isGone =
    (after !== null || place.after.length === 0) && (before !== null || place.before.length === 0);
  return isGone || isLate ? (after ?? before) : null;
}

/**
 * Focuses the item or control that held focus once the collection renders it (a virtual layout
 * renders its items after measuring), or the item that took its place when it is gone, without
 * scrolling: the carried scroll offset already places the view. Stops when focus lands anywhere
 * first, or after a few frames. Returns a function that stops waiting.
 */
export function refocusItem(collection: HTMLElement, place: FocusPlace): () => void {
  const owner = collection.ownerDocument;
  const view = owner.defaultView;
  const attempt = (isLate = false) => {
    if (!isFocusLost(owner)) return true;
    const target = findFocusTarget(collection, place, isLate);
    target?.focus({ preventScroll: true });
    return target !== null;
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
    if (frames >= REFOCUS_FRAMES) {
      stop();
      attempt(true);
    } else frame = view.requestAnimationFrame(tick);
  };
  observer.observe(collection, { childList: true, subtree: true });
  owner.addEventListener('focusin', stop, true);
  frame = view.requestAnimationFrame(tick);
  return stop;
}

/**
 * Keeps focus on the same item when a collection mounts afresh for another `mode` (a layout, or
 * virtualized or not): the item that held focus, or the control in it, if focus had not moved
 * elsewhere, takes it again, and the next item does when it is gone. Returns the ref for the
 * collection's root, whose items carry `data-key`.
 */
export function useCarriedFocus<E extends HTMLElement>(mode: string) {
  const collectionRef = useRef<E>(null);
  const focused = useRef<FocusPlace | null>(null);
  useLayoutEffect(() => {
    const collection = collectionRef.current;
    if (!collection) return undefined;
    const onFocusIn = (event: FocusEvent) => {
      focused.current = readFocusPlace(isElement(event.target) ? event.target : null);
    };
    // Focus moved elsewhere names where it went. Focus that goes nowhere either left with its item
    // (the item is gone, or the window lost focus and the item is still the active element), which
    // keeps the key, or went to the page because the reader pressed on blank content, which drops it.
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (isNode(next)) {
        if (!collection.contains(next)) focused.current = null;
        return;
      }
      const left = isElement(event.target) ? event.target : null;
      const leftPlace = focused.current;
      queueMicrotask(() => {
        const moved = left?.isConnected && !isFocused(left);
        if (moved && focused.current === leftPlace) focused.current = null;
      });
    };
    collection.addEventListener('focusin', onFocusIn);
    collection.addEventListener('focusout', onFocusOut);
    // Listening already, so the item that takes focus is the one kept from here on.
    const place = focused.current;
    const stopRefocus = place === null ? undefined : refocusItem(collection, place);
    return () => {
      stopRefocus?.();
      // The old collection still holds the items it drew when another one takes its place.
      if (focused.current) focused.current = withNeighbours(collection, focused.current);
      collection.removeEventListener('focusin', onFocusIn);
      collection.removeEventListener('focusout', onFocusOut);
    };
  }, [mode]);
  return collectionRef;
}
