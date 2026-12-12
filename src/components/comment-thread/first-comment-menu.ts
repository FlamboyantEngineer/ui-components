'use client';

import {
  createContext,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import type { Key, Selection } from '../../core/props.js';
import { getComposedActiveElement, isFocusLost } from '../../utils/composed-focus.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { MenuEntry } from '../menu/menu.js';
import type { ThreadExpansion } from './comment-thread-expansion.js';

/** The opening comment's menu as it hands it to the thread's header. */
export interface FirstCommentMenu {
  entries: readonly MenuEntry[];
  run: (key: Key) => void;
  menuRef: RefObject<HTMLButtonElement | HTMLAnchorElement | null>;
}

/** Where the opening comment publishes its menu, and the thread's header reads it. */
export interface FirstCommentMenuStore {
  get: () => FirstCommentMenu | null;
  set: (menu: FirstCommentMenu | null) => void;
  subscribe: (listener: () => void) => () => void;
}

export const editKey = 'edit';
export const FirstCommentMenuContext = createContext<FirstCommentMenuStore | null>(null);
const noStore = () => () => {};
const noMenu = () => null;
const emptyActions = { entries: [], run: () => false } as const;

/**
 * The caller's keys need only be unique within its own menu. Scope them before combining
 * menus, including nested items and section selections. Built-in actions keep private keys.
 */
export function createCommentMenu(
  entries: readonly MenuEntry[] | undefined,
  onAction: ((key: Key) => void) | undefined,
  owner: 'reply' | 'thread',
) {
  if (!entries?.length) return emptyActions;
  const original = new Map<Key, Key>();
  const scope = (key: Key) => `${owner}:${toKeyIdentity(key)}`;
  const toKeys = (keys: Iterable<Key> | undefined) =>
    keys === undefined || keys === 'all' ? keys : Array.from(materializeIterator(keys), scope);
  const fromKeys = (keys: Selection): Selection =>
    keys === 'all' ? keys : new Set([...keys].map((key) => original.get(key) ?? key));
  function toEntry(entry: MenuEntry): MenuEntry {
    const id = scope(entry.id);
    original.set(id, entry.id);
    if (entry.type === 'separator') return { ...entry, id };
    if (entry.type === 'section') {
      const { onSelectionChange } = entry;
      return {
        ...entry,
        id,
        items: entry.items.map(toEntry),
        selectedKeys: toKeys(entry.selectedKeys),
        defaultSelectedKeys: toKeys(entry.defaultSelectedKeys),
        onSelectionChange:
          onSelectionChange && ((keys: Selection) => onSelectionChange(fromKeys(keys))),
      };
    }
    return { ...entry, id, items: entry.items?.map(toEntry) };
  }
  return {
    entries: entries.map(toEntry),
    run(key: Key) {
      const id = original.get(key);
      if (id === undefined) return false;
      onAction?.(id);
      return true;
    },
  };
}

export function useFirstCommentMenuStore(enabled = false) {
  return useMemo(() => (enabled ? createFirstCommentMenuStore() : null), [enabled]);
}

function createFirstCommentMenuStore(): FirstCommentMenuStore {
  let menu: FirstCommentMenu | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => menu,
    set: (next) => {
      if (menu === next) return;
      menu = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Only the header subscribes, so publishing cannot render the opening comment again.
 * A controlled thread may expand later. Wait for the visible body and leave focus alone
 * if the reader has already moved on or the opening comment changed.
 */
export function useFirstCommentMenu(
  store: FirstCommentMenuStore | null,
  expansion: ThreadExpansion | null,
): FirstCommentMenu | null {
  const menu = useSyncExternalStore(store?.subscribe ?? noStore, store?.get ?? noMenu, noMenu);
  const requested = useRef<{ menuRef: FirstCommentMenu['menuRef']; itemId: string } | null>(null);
  useEffect(() => {
    const pending = requested.current;
    if (!pending) return;
    const current = store?.get();
    const button = pending.menuRef.current;
    if (
      !button ||
      current?.menuRef !== pending.menuRef ||
      !current.entries.some((entry) => entry.id === editKey)
    ) {
      requested.current = null;
      return;
    }
    if (expansion?.isExpanded === false) return;
    requested.current = null;
    // The menu may still hold focus until its closing animation finishes.
    const active = getComposedActiveElement(button);
    if (
      active === button ||
      (pending.itemId && active?.id === pending.itemId) ||
      isFocusLost(button)
    )
      current.run(editKey);
  }, [store, menu, expansion]);
  if (!menu) return null;
  return {
    ...menu,
    run(key) {
      requested.current = null;
      if (key !== editKey || !expansion || expansion.isExpanded) return menu.run(key);
      const button = menu.menuRef.current;
      requested.current = {
        menuRef: menu.menuRef,
        itemId: (button && getComposedActiveElement(button)?.id) ?? '',
      };
      expansion.toggle();
    },
  };
}

/** Publish the complete entries, including caller actions, selection and availability. */
export function usePublishedMenu(
  entries: readonly MenuEntry[],
  run: (key: Key) => void,
  menuRef: FirstCommentMenu['menuRef'],
): boolean {
  const store = useContext(FirstCommentMenuContext);
  useLayoutEffect(() => () => store?.set(null), [store]);
  useLayoutEffect(() => {
    store?.set(entries.length > 0 ? { entries, run, menuRef } : null);
  }, [store, entries, run, menuRef]);
  return store !== null;
}
