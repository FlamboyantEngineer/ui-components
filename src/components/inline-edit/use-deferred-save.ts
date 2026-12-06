'use client';

import { useEffect, useState } from 'react';

/** A save that waits for the task asking for it to end, or for the next key, whichever is first. */
export interface DeferredSave {
  /** Runs `save` once the current task ends, in place of any save waiting. */
  schedule(save: () => void): void;
  /** Runs the waiting save now, if there is one. */
  flush(): void;
  /** Drops the waiting save. */
  drop: () => void;
}

/**
 * One deferred save at a time (UIC-INLINE-EDIT-1.4): the editor's own handling of Enter or of a
 * blur updates the value being edited before the save reads it, and a key that comes first runs
 * the save before it acts, so the save never takes text typed after Enter. Unmounting drops it.
 */
export function useDeferredSave(): DeferredSave {
  const [deferred] = useState<DeferredSave>(() => {
    let waiting: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const drop = () => {
      clearTimeout(timer);
      waiting = null;
    };
    const flush = () => {
      const save = waiting;
      drop();
      save?.();
    };
    return {
      schedule: (save) => {
        drop();
        waiting = save;
        timer = setTimeout(flush, 0);
      },
      flush,
      drop,
    };
  });
  useEffect(() => deferred.drop, [deferred]);
  return deferred;
}
