'use client';

import { useLayoutEffect, useRef } from 'react';

/**
 * Watches the element `getElement` returns after each commit (none for `null`): `start` begins on
 * it and returns what stops it. The watch lasts for as long as it is the same element and the same
 * `key`, whatever renders between; another one starts anew, and unmounting stops it.
 */
export function useWatchedElement<E extends Element>(
  getElement: () => E | null | undefined,
  start: (element: E) => () => void,
  key?: readonly string[],
) {
  const watched = useRef<{
    element: E;
    key: readonly string[] | undefined;
    stop: () => void;
  } | null>(null);
  useLayoutEffect(() => {
    const element = getElement() ?? null;
    if (element && watched.current?.element === element && watched.current.key === key) return;
    watched.current?.stop();
    watched.current = element && { element, key, stop: start(element) };
  });
  useLayoutEffect(
    () => () => {
      watched.current?.stop();
      watched.current = null;
    },
    [],
  );
}
