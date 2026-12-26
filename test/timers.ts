// Time as a test runs it: fake timers that a user's typing and React's updates follow.

import { act } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { vi } from 'vitest';

/** Lets `ms` pass on the fake clock, with the updates it causes drawn. */
export async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

/** Lets `ms` pass on the fake clock at once, for a test that awaits nothing. */
export function step(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/**
 * Lets `ms` of real time pass, to prove that nothing follows or to outlast what no event ends. To
 * wait for something, use `waitFor`.
 */
export async function pause(ms = 10) {
  await act(async () => {
    await new Promise((done) => {
      setTimeout(done, ms);
    });
  });
}

/** Stops the clock and returns a user whose own pauses move it on. */
export function useFakeClock() {
  vi.useFakeTimers();
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}
