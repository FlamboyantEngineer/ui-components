import { startTimer } from '../../utils/start-timer.js';

/**
 * A toast counts only its running time. Zero remaining is due. Null has no lifetime. It reads the
 * monotonic clock, which a correction of the system clock leaves alone.
 */
export function createToastTimer(timeout: number, onExpire: () => void) {
  let remaining = timeout > 0 ? timeout : null;
  let deadline = 0;
  let stop: (() => void) | undefined;

  function pause() {
    if (!stop) return;
    stop();
    stop = undefined;
    remaining = Math.max(0, deadline - performance.now());
  }

  function resume() {
    if (stop || remaining === null) return;
    deadline = performance.now() + remaining;
    stop = startTimer(remaining, () => {
      stop = undefined;
      remaining = null;
      onExpire();
    });
  }

  let runners = 0;
  /** Counts a renderer that wants the timer running; the timer pauses once none does. */
  function run(): () => void {
    runners += 1;
    resume();
    let isReleased = false;
    return () => {
      if (isReleased) return;
      isReleased = true;
      runners -= 1;
      if (runners === 0) pause();
    };
  }

  return {
    pause,
    run,
    reset: (nextTimeout: number) => {
      pause();
      remaining = nextTimeout > 0 ? nextTimeout : null;
    },
  };
}
