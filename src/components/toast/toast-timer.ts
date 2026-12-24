const maximumDelay = 2 ** 31 - 1;

/**
 * A toast counts only its running time. Zero remaining is due. Null has no lifetime. It reads the
 * monotonic clock, which a correction of the system clock leaves alone.
 */
export function createToastTimer(timeout: number, onExpire: () => void) {
  let remaining = timeout > 0 ? timeout : null;
  let deadline = 0;
  let handle: ReturnType<typeof setTimeout> | undefined;

  function pause() {
    if (handle === undefined) return;
    clearTimeout(handle);
    handle = undefined;
    remaining = Math.max(0, deadline - performance.now());
  }

  function resume() {
    if (handle !== undefined || remaining === null) return;
    const delay = Math.min(remaining, maximumDelay);
    const needsAnotherTimeout = delay < remaining;
    deadline = performance.now() + remaining;
    handle = setTimeout(() => {
      handle = undefined;
      if (needsAnotherTimeout) {
        remaining = Math.max(0, deadline - performance.now());
        resume();
        return;
      }
      remaining = null;
      onExpire();
    }, delay);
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
