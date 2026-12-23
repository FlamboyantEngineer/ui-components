'use client';

// One value for the mounted states that share a storage key the library itself chose, such as the
// reader's sending options in every chat on the page (UIC-PROVIDER-6.5). Each state keeps its own
// copy, so a change is told to the others as the stored text, which each reads with its codec.

import { useCallback, useLayoutEffect, useRef } from 'react';
import type { StorageOwner, UiStorage } from './storage.js';

type Listener = (text: string | null) => void;

interface SharedValue {
  /** Counts the changes, so a state that was hidden meanwhile knows it missed one. */
  version: number;
  text: string | null;
  listeners: Set<Listener>;
}

const values = new WeakMap<UiStorage, Map<string, SharedValue>>();

function getSharedValue(storage: UiStorage, key: string): SharedValue {
  const byKey = values.get(storage) ?? new Map<string, SharedValue>();
  values.set(storage, byKey);
  const value = byKey.get(key) ?? { version: 0, text: null, listeners: new Set<Listener>() };
  byKey.set(key, value);
  return value;
}

/**
 * Follows the changes other states make under the same adapter and key while `isShared`, and
 * returns how to tell them of one. `onChange` gets the stored text, `null` for a removed value; the
 * text comes from the change itself, so an adapter that refuses writes keeps the states together
 * too.
 */
export function useSharedValue(
  owner: StorageOwner,
  isShared: boolean,
  onChange: Listener,
): (encode: () => string | null) => void {
  const latest = useRef(onChange);
  useLayoutEffect(() => {
    latest.current = onChange;
  });
  const seen = useRef<{ owner: StorageOwner; version: number } | null>(null);
  const own = useRef<Listener | null>(null);
  useLayoutEffect(() => {
    if (!isShared || !owner.storage || owner.key === undefined) return undefined;
    const value = getSharedValue(owner.storage, owner.key);
    const listener: Listener = (text) => {
      seen.current = { owner, version: value.version };
      latest.current(text);
    };
    // Shown again after a change it was not there to hear.
    const missed = seen.current?.owner === owner && seen.current.version !== value.version;
    if (missed) listener(value.text);
    seen.current = { owner, version: value.version };
    value.listeners.add(listener);
    own.current = listener;
    return () => {
      value.listeners.delete(listener);
      own.current = null;
    };
  }, [owner, isShared]);
  return useCallback(
    (encode) => {
      const listener = own.current;
      if (!listener || !owner.storage || owner.key === undefined) return;
      let text: string | null;
      try {
        text = encode();
      } catch {
        // Best effort, as the write itself is: a value with no text stays this state's own.
        return;
      }
      const value = getSharedValue(owner.storage, owner.key);
      value.version += 1;
      value.text = text;
      seen.current = { owner, version: value.version };
      for (const other of value.listeners) if (other !== listener) other(text);
    },
    [owner],
  );
}
