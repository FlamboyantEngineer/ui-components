'use client';

// The one way a component persists a value the caller may also control. Shared by Navigation Rail,
// Tabs, Dock Panel, Split View and Chat.

import { useCallback } from 'react';
import { useControlledHandover } from '../core/controllable-state.js';
import { type PersistentStateCodec, useStorage } from '../core/provider.js';
import { useStoredState } from '../core/use-stored-state.js';
import { useLatest } from './use-latest.js';

interface PersistedValueOptions<T> {
  /** The controlled value, which storage never overrides and which is never stored. */
  value: T | undefined;
  /** The value while nothing readable is stored, or a function that computes it once. */
  defaultValue: T | (() => T);
  /** Reports every change, controlled or not. */
  onChange?: ((value: T) => void) | undefined;
  /** Where the uncontrolled value persists through the provider storage; without it, plain state. */
  persistKey: string | undefined;
  /** Reads and writes the stored value; a stored value it cannot read gives the default. */
  codec: PersistentStateCodec<T>;
  /** Follows the changes other mounted components make under the same key. */
  isShared?: boolean | undefined;
}

/**
 * The caller's `value` while it is defined, else a value held by the component and persisted under
 * `persistKey` through the provider storage. Setting it stores it while uncontrolled and always
 * reports it through `onChange`. The setter keeps its identity across a new `onChange`.
 */
export function usePersistedValue<T>({
  value,
  defaultValue,
  onChange,
  persistKey,
  codec,
  isShared,
}: PersistedValueOptions<T>): [T, (next: T) => void] {
  const isControlled = value !== undefined;
  const [own, setOwn] = useStoredState(isControlled ? undefined : persistKey, defaultValue, {
    adapter: useStorage(),
    codec,
    isShared,
  });
  // On release a storage key restores its own saved value. Plain state keeps the last prop.
  useControlledHandover(value, persistKey === undefined ? setOwn : undefined);
  const latestChange = useLatest(onChange);
  const setValue = useCallback(
    (next: T) => {
      if (!isControlled) setOwn(next);
      latestChange.current?.(next);
    },
    [isControlled, setOwn, latestChange],
  );
  return [isControlled ? value : own, setValue];
}
