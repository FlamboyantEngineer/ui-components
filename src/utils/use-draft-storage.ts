'use client';

import { type PersistentStateCodec, useStorage } from '../core/provider.js';
import { useStoredState } from '../core/use-stored-state.js';

/** Only an uncontrolled composer reads and writes its saved draft. */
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
  return useStoredState(value === undefined ? persistKey : undefined, initial, {
    adapter: useStorage(),
    codec,
    isEmpty,
    writeDelay: 300,
  });
}
