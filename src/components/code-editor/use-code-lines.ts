'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { CodeTokenizer } from './code-layers.js';
import { createCodeLineCache } from './code-line-cache.js';

/** How long typing pauses before a custom syntax's tokens are checked against the whole source. */
const checkDelay = 400;

/** The characters one slice of that check reads, a few milliseconds' work, between frames. */
const checkSlice = 64 * 1024;

/**
 * The source's lines with their tokens, from a cache that keeps each line's record while its text
 * and tokens stay, tokenizing again only around an edit when the tokenizer allows. For custom
 * syntax rules, which may read far past their token, it checks the edits' tokens against the whole
 * source's once typing pauses, a slice at a time, and draws again if they differ.
 */
export function useCodeLines(value: string, tokenize: CodeTokenizer | undefined, upTo: number) {
  const [cache] = useState(() => {
    const created = createCodeLineCache();
    const listeners = new Set<() => void>();
    return {
      ...created,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      notify: () => listeners.forEach((listener) => listener()),
    };
  });
  const lines = useSyncExternalStore(
    cache.subscribe,
    () => cache.update(value, tokenize, upTo),
    () => cache.update(value, tokenize, upTo),
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const result = cache.check(checkSlice);
      if (result === 'pending') timer = setTimeout(step, 0);
      else if (result) cache.notify();
    };
    timer = setTimeout(step, checkDelay);
    return () => clearTimeout(timer);
  }, [cache, value, tokenize]);
  const chunks = useMemo(() => cache.chunk(lines), [cache, lines]);
  return { cache, lines, chunks };
}

/** The source's lines, their chunks and the cache they come from. */
export type CodeLines = ReturnType<typeof useCodeLines>;
