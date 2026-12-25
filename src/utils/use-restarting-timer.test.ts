import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRestartingTimer } from './use-restarting-timer.js';

beforeEach(() => {
  vi.useFakeTimers();
});

describe('a timer that starts over', () => {
  it('UIC-SCROLL-REGION-2.8 runs only the latest callback, once', () => {
    const { result } = renderHook(() => useRestartingTimer());
    const runs: string[] = [];
    result.current.start(100, () => runs.push('first'));
    vi.advanceTimersByTime(60);
    result.current.start(100, () => runs.push('second'));
    vi.advanceTimersByTime(60);
    expect(runs).toEqual([]);
    expect(result.current.isRunning()).toBe(true);
    vi.advanceTimersByTime(500);
    expect(runs).toEqual(['second']);
    expect(result.current.isRunning()).toBe(false);
  });

  it('UIC-SCROLL-REGION-2.8 runs nothing once cancelled or unmounted', () => {
    const { result, unmount } = renderHook(() => useRestartingTimer());
    const runs: string[] = [];
    result.current.start(100, () => runs.push('cancelled'));
    result.current.cancel();
    vi.advanceTimersByTime(200);
    result.current.start(100, () => runs.push('unmounted'));
    unmount();
    vi.advanceTimersByTime(200);
    expect(runs).toEqual([]);
  });

  it('UIC-SCROLL-REGION-2.8 reports a wait that unmounting stops, and only then', () => {
    const onStop = vi.fn();
    const idle = renderHook(() => useRestartingTimer(onStop));
    idle.result.current.start(100, () => {});
    vi.advanceTimersByTime(100);
    idle.unmount();
    expect(onStop).not.toHaveBeenCalled();
    const waiting = renderHook(() => useRestartingTimer(onStop));
    waiting.result.current.start(100, () => {});
    waiting.unmount();
    expect(onStop).toHaveBeenCalledOnce();
  });
});
