'use client';

import { useControlledHandover } from '../core/controllable-state.js';
import { type PersistentStateCodec, useStorage } from '../core/provider.js';
import { useStoredState } from '../core/use-stored-state.js';

/**
 * Only an uncontrolled composer reads and writes its saved draft. When the host stops controlling
 * the draft, one without a storage key keeps the last controlled value.
 */
export function useDraftStorage<T>({
  value,
  persistKey,
  initial,
  codec,
  isEmpty,
}: {
  value: T | undefined;
  persistKey: string | undefined;
  initial: T | (() => T);
  codec: PersistentStateCodec<T>;
  isEmpty: (draft: T) => boolean;
}) {
  const stored = useStoredState(value === undefined ? persistKey : undefined, initial, {
    adapter: useStorage(),
    codec,
    isEmpty,
    writeDelay: 300,
  });
  const [, setOwn] = stored;
  useControlledHandover(value, persistKey === undefined ? setOwn : undefined);
  return stored;
}
