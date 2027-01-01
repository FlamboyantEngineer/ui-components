'use client';

// The elements of a plot's drawn values, by key, for the plot's delegated handlers.

import { useState } from 'react';

/**
 * The stable ref callback of each key, and the key of each element it was given. A callback lives
 * as long as its key is among the points (`prune`), not as long as its element: React detaches and
 * attaches refs again under StrictMode and when an element's type changes, and a new callback each
 * time would re-render every memoized mark.
 */
export function useMarkElements() {
  const [registry] = useState(() => {
    const elements = new Map<string, SVGElement>();
    const keys = new WeakMap<EventTarget, string>();
    const callbacks = new Map<string, (element: SVGElement | null) => void>();
    const refFor = (key: string) => {
      let callback = callbacks.get(key);
      if (!callback) {
        let own: SVGElement | null = null;
        callback = (element) => {
          // Detaching forgets only the element this callback set, never a newer one.
          if (own && elements.get(key) === own) elements.delete(key);
          if (own) keys.delete(own);
          own = element;
          if (element) {
            elements.set(key, element);
            keys.set(element, key);
          }
        };
        callbacks.set(key, callback);
      }
      return callback;
    };
    const prune = (live: ReadonlyMap<string, unknown>) => {
      for (const key of callbacks.keys()) if (!live.has(key)) callbacks.delete(key);
    };
    return { elements, keys, refFor, prune };
  });
  return registry;
}
