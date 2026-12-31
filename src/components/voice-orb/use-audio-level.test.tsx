import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAudioLevel as RootUseAudioLevel } from '../../index.js';
import {
  type AudioLevelSource,
  followLevel,
  measureLevel,
  useAudioLevel,
} from './use-audio-level.js';

/** An analyser stand-in whose waveform swings by `amplitude` around the middle (128). */
function waveSource(fftSize = 32) {
  const source = {
    fftSize,
    amplitude: 0,
    reads: 0,
    getByteTimeDomainData(array: Uint8Array) {
      source.reads += 1;
      for (let index = 0; index < array.length; index += 1) {
        array[index] = 128 + (index % 2 === 0 ? source.amplitude : -source.amplitude);
      }
    },
  } satisfies AudioLevelSource & { amplitude: number; reads: number };
  return source;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});

afterEach(() => {
  vi.useRealTimers();
});

/** Runs `count` animation frames. */
function frames(count: number) {
  act(() => {
    vi.advanceTimersByTime(16 * count);
  });
}

describe('useAudioLevel', () => {
  it('UIC-VOICE-ORB-3.1 measures a waveform as its loudness times the gain, silent under the floor', () => {
    expect(measureLevel(new Uint8Array([128, 128, 128, 128]))).toBe(0);
    expect(measureLevel(new Uint8Array([160, 96, 160, 96]))).toBeCloseTo(0.75);
    expect(measureLevel(new Uint8Array([160, 96]), { gain: 1 })).toBeCloseTo(0.25);
    expect(measureLevel(new Uint8Array([255, 0]))).toBe(1);
    expect(measureLevel(new Uint8Array([130, 126]))).toBe(0);
    expect(measureLevel(new Uint8Array([130, 126]), { floor: 0 })).toBeCloseTo(0.047, 2);
    expect(measureLevel(new Uint8Array([]))).toBe(0);
    expect(RootUseAudioLevel).toBe(useAudioLevel);
  });

  it('UIC-VOICE-ORB-3.1 reads the source once a frame, and stops without it', () => {
    const source = waveSource();
    const { result, rerender, unmount } = renderHook(
      ({ from }: { from: AudioLevelSource | undefined }) => useAudioLevel(from),
      { initialProps: { from: undefined as AudioLevelSource | undefined } },
    );
    frames(3);
    expect(result.current).toBe(0);
    expect(source.reads).toBe(0);
    source.amplitude = 32;
    rerender({ from: source });
    frames(1);
    expect(result.current).toBeCloseTo(0.75);
    const read = source.reads;
    frames(4);
    expect(source.reads).toBe(read + 4);
    rerender({ from: undefined });
    expect(result.current).toBe(0);
    const stopped = source.reads;
    frames(4);
    expect(source.reads).toBe(stopped);
    rerender({ from: source });
    unmount();
    const unmounted = source.reads;
    frames(4);
    expect(source.reads).toBe(unmounted);
  });

  it('UIC-VOICE-ORB-3.2 rises at once and falls gradually to silence', () => {
    expect(followLevel(0.2, 0.8)).toBe(0.8);
    expect(followLevel(0.8, 0.3)).toBeCloseTo(0.7);
    const source = waveSource();
    source.amplitude = 64;
    const { result } = renderHook(() => useAudioLevel(source));
    frames(1);
    expect(result.current).toBe(1);
    source.amplitude = 0;
    frames(1);
    expect(result.current).toBeCloseTo(0.8);
    frames(1);
    expect(result.current).toBeCloseTo(0.64);
    frames(40);
    expect(result.current).toBe(0);
  });
});
