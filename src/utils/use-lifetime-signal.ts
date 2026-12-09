'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useLatest } from './use-latest.js';

/**
 * Returns `begin`, which an async operation calls when it starts and keeps the signal it returns:
 * the signal aborts when the component that started the operation unmounts, or when a hidden
 * `Activity` takes its effects down, so the operation settles without calling back into its host,
 * moving focus or setting state. An operation keeps its own signal, so one started before a
 * remount stays aborted after it. `onEnd` runs as the signal aborts: a hidden `Activity` keeps the
 * component's state, so it clears what the aborted operations left pending (on a real unmount
 * setting state there does nothing).
 */
export function useLifetimeSignal(onEnd?: () => void): () => AbortSignal {
  const lifetime = useRef<AbortController | null>(null);
  const end = useLatest(onEnd);
  useEffect(() => {
    // An operation begun before this effect ran shares the controller it created.
    if (!lifetime.current || lifetime.current.signal.aborted) {
      lifetime.current = new AbortController();
    }
    const controller = lifetime.current;
    return () => {
      controller.abort();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the latest `onEnd` is the one to run, not the one of the render that ran the effect
      end.current?.();
    };
  }, [end]);
  return useCallback(() => {
    lifetime.current ??= new AbortController();
    return lifetime.current.signal;
  }, []);
}
