'use client';

import { useEffect, useState } from 'react';
import { startTimer } from './start-timer.js';

/** True once an active flag's delay elapses; an absent or infinite delay never does. */
export function useDelayedFlag(isActive: boolean, delay: number | undefined): boolean {
  const [isElapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!isActive || delay === undefined) return undefined;
    const cancel = startTimer(delay, () => setElapsed(true));
    return () => {
      cancel();
      setElapsed(false);
    };
  }, [isActive, delay]);
  return isActive && isElapsed;
}

/** An active flag held back until it has stayed active for `delay` milliseconds; at once without one. */
export function useActiveAfter(isActive: boolean, delay: number): boolean {
  const isElapsed = useDelayedFlag(isActive, delay > 0 ? delay : undefined);
  return delay > 0 ? isElapsed : isActive;
}
