import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startTimer } from './start-timer.js';

const day = 86_400_000;

describe('startTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs once after an ordinary delay', () => {
    const run = vi.fn();
    startTimer(500, run);
    vi.advanceTimersByTime(499);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('never asks the browser for more than its longest delay, and still waits it out', () => {
    const run = vi.fn();
    const setTimer = vi.spyOn(globalThis, 'setTimeout');
    startTimer(60 * day, run);
    vi.advanceTimersByTime(60 * day - 1);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(setTimer.mock.calls.every(([, delay]) => Number(delay) < 2 ** 31)).toBe(true);
  });

  it('starts nothing for an infinite delay', () => {
    startTimer(Infinity, vi.fn());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels, between the parts of a long delay too', () => {
    const run = vi.fn();
    const cancel = startTimer(60 * day, run);
    vi.advanceTimersByTime(30 * day);
    cancel();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60 * day);
    expect(run).not.toHaveBeenCalled();
  });
});
