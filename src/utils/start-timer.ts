/** The longest delay a browser's timer takes; it runs a longer one at once. */
const maximumDelay = 2 ** 31 - 1;

/**
 * Calls `run` once after `delay` milliseconds, however long: `Infinity` never runs it. Returns the
 * function that cancels it.
 */
export function startTimer(delay: number, run: () => void): () => void {
  if (delay === Infinity) return () => undefined;
  let handle: ReturnType<typeof setTimeout>;
  const wait = (remaining: number) => {
    const chunk = Math.min(remaining, maximumDelay);
    handle = setTimeout(() => {
      if (remaining > chunk) wait(remaining - chunk);
      else run();
    }, chunk);
  };
  wait(delay);
  return () => clearTimeout(handle);
}
