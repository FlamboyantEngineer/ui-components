'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { UiStorage } from './storage.js';

/**
 * A change waiting to be written, with the store it belongs to; encoded only when written. `null`
 * from `encode` removes the stored item instead.
 */
interface PendingWrite {
  storage: UiStorage;
  key: string;
  encode: () => string | null;
}

/** The stored text under `key`, or `null` when there is none or the adapter throws (blocked storage). */
export function readStoredItem(storage: UiStorage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Writes changes to the adapter after `writeDelay`, keeping only the last one. The pending write
 * goes out at once when the key or adapter changes, the component unmounts or the page hides.
 */
export function useDelayedWrite(owner: {
  key: string | undefined;
  storage: UiStorage | undefined;
}) {
  const pending = useRef<PendingWrite | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const write = pending.current;
    pending.current = null;
    // Persistence is best effort: a codec or an adapter that throws drops the write, not the tree.
    try {
      if (write) {
        const text = write.encode();
        if (text === null) write.storage.removeItem(write.key);
        else write.storage.setItem(write.key, text);
      }
    } catch {
      // Dropped.
    }
  }, []);
  const schedule = useCallback(
    (write: PendingWrite, delay: number) => {
      pending.current = write;
      if (delay <= 0) return flush();
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [flush],
  );
  // Before the next owner's value is read or written, the last owner's change lands.
  useLayoutEffect(() => flush, [flush, owner.key, owner.storage]);
  // Mobile browsers often freeze or discard a hidden tab without `pagehide`: hiding writes too.
  useEffect(() => {
    if (!owner.storage || typeof window === 'undefined') return undefined;
    const onVisibilityChange = () => {
      if (window.document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    window.document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [flush, owner.storage]);
  return useMemo(() => ({ schedule, flush }), [schedule, flush]);
}
