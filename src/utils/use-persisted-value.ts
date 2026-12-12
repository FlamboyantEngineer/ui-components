'use client';

// The one way a component persists a value the caller may also control. Shared by Navigation Rail,
// Tabs, Dock Panel and Split View.

import { useCallback } from 'react';
import { useControlledHandover } from '../core/controllable-state.js';
import { type PersistentStateCodec, usePersistentState } from '../core/provider.js';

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
}

/**
 * The caller's `value` while it is defined, else a value held by the component and persisted under
 * `persistKey` through the provider storage. Setting it stores it while uncontrolled and always
 * reports it through `onChange`.
 */
export function usePersistedValue<T>({
  value,
  defaultValue,
  onChange,
  persistKey,
  codec,
}: PersistedValueOptions<T>): [T, (next: T) => void] {
  const isControlled = value !== undefined;
  const [own, setOwn] = usePersistentState(isControlled ? undefined : persistKey, defaultValue, {
    codec,
  });
  // On release a storage key restores its own saved value. Plain state keeps the last prop.
  useControlledHandover(value, persistKey === undefined ? setOwn : undefined);
  const setValue = useCallback(
    (next: T) => {
      if (!isControlled) setOwn(next);
      onChange?.(next);
    },
    [isControlled, setOwn, onChange],
  );
  return [isControlled ? value : own, setValue];
}
