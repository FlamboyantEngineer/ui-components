'use client';

import { flushSync } from 'react-dom';

/** Whether an animation can finish on its own, given its current playback state and timing. */
function isEnding(animation: Animation): boolean {
  const endTime = animation.effect?.getComputedTiming().endTime;
  return animation.playState !== 'paused' && Number.isFinite(Number(endTime ?? 0));
}

/**
 * Calls `onEnd` once the finite, unpaused ones of `animations` settle: at once when there are none.
 * Returns the function that stops waiting.
 */
export function waitForAnimations(animations: readonly Animation[], onEnd: () => void): () => void {
  const ending = animations.filter(isEnding);
  if (ending.length === 0) {
    onEnd();
    return () => {};
  }
  let isCancelled = false;
  const finish = () => {
    // Commit at once, so the element never paints in its unanimated state after an exit.
    if (!isCancelled) flushSync(onEnd);
  };
  void Promise.allSettled(ending.map((animation) => animation.finished)).then(finish);
  return () => {
    isCancelled = true;
  };
}
