'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { CodeTokenizer } from './code-layers.js';
import { createCodeLineCache } from './code-line-cache.js';

/** How long typing pauses before the whole source is tokenized again to check the edits' tokens. */
const verifyDelay = 400;

/**
 * The source's lines with their tokens, from a cache that keeps each line's record while its text
 * and tokens stay, tokenizing again only around an edit when the tokenizer allows. Once typing
 * pauses, it checks the edits' tokens against the whole source's and draws again if they differ.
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
      check: () => {
        if (created.verify()) listeners.forEach((listener) => listener());
      },
    };
  });
  const lines = useSyncExternalStore(
    cache.subscribe,
    () => cache.update(value, tokenize, upTo),
    () => cache.update(value, tokenize, upTo),
  );
  useEffect(() => {
    const timer = setTimeout(cache.check, verifyDelay);
    return () => clearTimeout(timer);
  }, [cache, value, tokenize]);
  const chunks = useMemo(() => cache.chunk(lines), [cache, lines]);
  return { cache, lines, chunks };
}

/** The source's lines, their chunks and the cache they come from. */
export type CodeLines = ReturnType<typeof useCodeLines>;
