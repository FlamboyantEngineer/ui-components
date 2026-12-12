'use client';

import { type PersistentStateCodec, usePersistentState } from '../core/provider.js';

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
  return usePersistentState(value === undefined ? persistKey : undefined, initial, {
    codec,
    isEmpty,
    writeDelay: 300,
  });
}
