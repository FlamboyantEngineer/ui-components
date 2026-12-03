'use client';

import { createContext, useContext, useLayoutEffect, useSyncExternalStore } from 'react';
import type { Key } from '../../core/props.js';
import { useLatest } from '../../utils/use-latest.js';
import type { MenuEntry } from '../menu/menu.js';

/** The opening comment's menu as it hands it to the thread's header. */
export interface FirstCommentMenu {
  entries: readonly MenuEntry[];
  run: (key: Key) => void;
}

/** Where the opening comment publishes its menu, and the thread's header reads it. */
export interface FirstCommentMenuStore {
  get: () => FirstCommentMenu | null;
  set: (menu: FirstCommentMenu | null) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createFirstCommentMenuStore(): FirstCommentMenuStore {
  let menu: FirstCommentMenu | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => menu,
    set: (next) => {
      menu = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The store of a thread whose opening comment's menu moves to its header, around that comment. */
export const FirstCommentMenuContext = createContext<FirstCommentMenuStore | null>(null);

const noStore = () => () => {};
const noMenu = () => null;

/** The opening comment's menu, while the store holds one. */
export function useFirstCommentMenu(store: FirstCommentMenuStore | null): FirstCommentMenu | null {
  return useSyncExternalStore(store?.subscribe ?? noStore, store?.get ?? noMenu, noMenu);
}

/**
 * Hands the comment's menu to its thread's header when the comment is the opening one of a thread
 * that asks for it. The menu is published again only when its entries change, and withdrawn when
 * it empties or the comment unmounts.
 */
export function usePublishedMenu(entries: readonly MenuEntry[], run: (key: Key) => void): void {
  const store = useContext(FirstCommentMenuContext);
  const latestRun = useLatest(run);
  useLayoutEffect(() => {
    if (!store || entries.length === 0) return undefined;
    store.set({ entries, run: (key) => latestRun.current(key) });
    return () => store.set(null);
  }, [store, entries, latestRun]);
}
