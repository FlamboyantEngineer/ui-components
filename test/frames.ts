import { act } from '@testing-library/react';
import { vi } from 'vitest';

/** Queues the animation frames a test asks for until it runs them. */
export function queueFrames() {
  const frames = new Map<number, FrameRequestCallback>();
  let lastId = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    lastId += 1;
    frames.set(lastId, callback);
    return lastId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  return {
    /** How many frames wait. */
    get size() {
      return frames.size;
    },
    /** The callbacks that wait, left in the queue. */
    pending: () => [...frames.values()],
    /** Runs the frames that wait; one they ask for waits for the next run. */
    run() {
      const callbacks = [...frames.values()];
      frames.clear();
      act(() => {
        for (const callback of callbacks) callback(0);
      });
    },
  };
}

/** Lets the page draw its next frame, and React the updates that come with it. */
export const nextFrame = () =>
  act(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      }),
  );
