'use client';

// Measures the growing text areas of a long list together: one by one, each would lay out the whole
// list again.

import { createContext, type ReactNode, useLayoutEffect, useState } from 'react';
import { type AutoGrowFit, fitAll } from './auto-grow-fit.js';

interface AutoGrowQueue {
  /** Fits a text area with the others of the same commit. */
  add: (fit: AutoGrowFit) => void;
  flush: () => void;
}

/** The queue of the batch around a growing text area; `null` where each measures by itself. */
export const AutoGrowBatchContext = createContext<AutoGrowQueue | null>(null);

function createQueue(): AutoGrowQueue {
  let waiting: AutoGrowFit[] = [];
  const flush = () => {
    const fits = waiting;
    waiting = [];
    if (fits.length > 0) fitAll(fits);
  };
  return {
    add(fit) {
      // A commit that draws only the text area runs no effect of the batch: still before paint.
      if (waiting.length === 0) queueMicrotask(flush);
      waiting.push(fit);
    },
    flush,
  };
}

/** Measures the growing text areas among its children together, at the end of each commit. */
export function AutoGrowBatch({ children }: { children: ReactNode }) {
  const [queue] = useState(createQueue);
  // After the effects of every child, which queue what they need measured.
  useLayoutEffect(() => queue.flush());
  return <AutoGrowBatchContext value={queue}>{children}</AutoGrowBatchContext>;
}
