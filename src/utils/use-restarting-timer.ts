'use client';

import { useEffect, useState } from 'react';
import { startTimer } from './start-timer.js';

/** One timer: starting it again replaces the wait that is running. */
interface RestartingTimer {
  /** Calls `run` once after `delay` milliseconds, unless the timer starts again or is cancelled. */
  start: (delay: number, run: () => void) => void;
  cancel: () => void;
  /** Whether a wait is under way. */
  isRunning: () => boolean;
}

function createRestartingTimer(): RestartingTimer {
  let stop: (() => void) | undefined;
  // A stopped timer is forgotten too: the effects of a kept tree stop and start again when an
  // `Activity` hides and shows it, and a timer that still counted as running would never start.
  const cancel = () => {
    stop?.();
    stop = undefined;
  };
  return {
    cancel,
    isRunning: () => stop !== undefined,
    start(delay, run) {
      cancel();
      stop = startTimer(delay, () => {
        stop = undefined;
        run();
      });
    },
  };
}

/** A timer that starts over on each `start` and stops when the component unmounts. */
export function useRestartingTimer(): RestartingTimer {
  const [timer] = useState(createRestartingTimer);
  useEffect(() => timer.cancel, [timer]);
  return timer;
}
