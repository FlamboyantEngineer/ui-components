'use client';

import {
  type FocusEvent as ReactFocusEvent,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from './automatic-virtualization.js';
import { isFocused, isFocusLost } from './focus-target.js';

/**
 * The most items a collection draws in full to keep a control in it mounted. Drawing more would
 * freeze the page for longer than the control is worth.
 */
export const HELD_ITEM_LIMIT = 10 * AUTOMATIC_VIRTUALIZATION_COUNT;

const gridSelector = '[role="grid"], [role="treegrid"]';

/** Whether `target` is the collection's own grid, or one of its rows, cells or column headers. */
function isCollectionItem(root: Element, target: Element): boolean {
  if (!root.contains(target)) return false;
  const grid = root.matches(gridSelector) ? root : root.querySelector(gridSelector);
  if (target === grid) return true;
  return target.hasAttribute('data-key') && target.parentElement?.closest(gridSelector) === grid;
}

/**
 * Where focus is, for one collection: React's focus events reach the collection from the overlays
 * opened inside it too, so a menu, a popover or an editor of a row counts as in the collection.
 */
function createFocusHold() {
  let focused: Element | null = null;
  let isControl = false;
  let committed: boolean | null = null;
  let notify: (() => void) | null = null;
  let stopWatching: (() => void) | null = null;

  /** Whether focus is on the control, or fell to the page because an overlay or editor closed. */
  const isHeld = () =>
    focused !== null &&
    isControl &&
    (isFocused(focused) || (!focused.isConnected && isFocusLost(focused)));

  const leave = () => {
    focused = null;
    stopWatching?.();
    stopWatching = null;
    notify?.();
  };
  // React has recorded a focus move inside the collection by the time it reaches the document.
  const onFocusIn = () => {
    if (focused && !isFocused(focused)) leave();
    // An item of the collection holds nothing, so a mode that waited for a control can follow now.
    else if (!isControl) notify?.();
  };
  const onFocusOut = (event: FocusEvent) => {
    if (event.relatedTarget !== null) return;
    queueMicrotask(() => {
      if (focused?.isConnected && !isFocused(focused)) leave();
    });
  };
  const watch = (owner: Document) => {
    owner.addEventListener('focusin', onFocusIn);
    owner.addEventListener('focusout', onFocusOut);
    stopWatching = () => {
      owner.removeEventListener('focusin', onFocusIn);
      owner.removeEventListener('focusout', onFocusOut);
    };
  };

  return {
    subscribe: (onChange: () => void) => {
      notify = onChange;
      return () => {
        notify = null;
        stopWatching?.();
        stopWatching = null;
      };
    },
    commit: (isVirtualized: boolean) => {
      committed = isVirtualized;
    },
    onFocusCapture: (event: ReactFocusEvent<Element>) => {
      focused = event.target;
      isControl = !isCollectionItem(event.currentTarget, event.target);
      if (!stopWatching) watch(event.target.ownerDocument);
    },
    read: ({ virtualizes, isAutomatic, canDrawAll }: HeldVirtualizationOptions) => {
      if (!isAutomatic || committed === null || committed === virtualizes) return virtualizes;
      return isHeld() && (committed || canDrawAll()) ? committed : virtualizes;
    },
  };
}

interface HeldVirtualizationOptions {
  /** Whether the collection virtualizes by its options and its count. */
  virtualizes: boolean;
  /** Whether the count alone decided that, so the collection may wait before it follows. */
  isAutomatic: boolean;
  /** Whether the items are few enough (`HELD_ITEM_LIMIT`) to draw them all while waiting. */
  canDrawAll: () => boolean;
}

/**
 * Whether a collection that virtualizes by itself does so now. Turning virtualization on or off
 * mounts the collection afresh, which would drop the text typed in a row's field, close an open
 * editor, menu or filter popover, and lose the focus in it. So while focus is in a control of the
 * collection, or in an overlay opened from one, it keeps the mode it has, and follows its count
 * once focus leaves or lands on an item. The root takes `onFocusCapture`.
 */
export function useHeldVirtualization(options: HeldVirtualizationOptions) {
  const [hold] = useState(createFocusHold);
  const isVirtualized = useSyncExternalStore(
    hold.subscribe,
    () => hold.read(options),
    () => options.virtualizes,
  );
  useLayoutEffect(() => hold.commit(isVirtualized), [hold, isVirtualized]);
  return { isVirtualized, onFocusCapture: hold.onFocusCapture };
}
