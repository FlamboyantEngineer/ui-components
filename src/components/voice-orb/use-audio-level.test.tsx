import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAudioLevel as RootUseAudioLevel } from '../../index.js';
import { createEnvelope, measureLevel } from './audio-level.js';
import { type AudioLevelSource, useAudioLevel } from './use-audio-level.js';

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
    expect(measureLevel(new Uint8Array([64, 192]), { gain: -3 })).toBe(0);
    expect(measureLevel(new Uint8Array([64, 192]), { gain: Number.NaN })).toBe(0);
    expect(measureLevel(new Uint8Array([64, 192]), { gain: Number.POSITIVE_INFINITY })).toBe(0);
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
    frames(40);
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

  it('UIC-VOICE-ORB-3.2 starts the envelope again from silence when the time goes back', () => {
    const envelope = createEnvelope(500);
    for (let at = 0; at <= 5000; at += 10) envelope(at, 1);
    expect(envelope(5000, 1)).toBe(1);
    expect(envelope(0, 0)).toBe(0);
    expect(envelope(16, 0)).toBe(0);
    expect(envelope(26, 1)).toBeCloseTo(0.02);
  });

  it('UIC-VOICE-ORB-3.2 counts a gap between readings as silence', () => {
    const envelope = createEnvelope(500);
    expect(envelope(0, 0)).toBe(0);
    expect(envelope(10_000, 1)).toBeCloseTo(0.2);
    expect(envelope(10_050, 1)).toBeCloseTo(0.3);
  });

  it('UIC-VOICE-ORB-3.2 averages the loudness over the last half second', () => {
    const envelope = createEnvelope(500);
    const feed = (from: number, to: number, loudness: number) => {
      let level = 0;
      for (let at = from; at <= to; at += 10) level = envelope(at, loudness);
      return level;
    };
    expect(envelope(0, 1)).toBe(0);
    expect(feed(10, 250, 1)).toBeCloseTo(0.5);
    expect(feed(260, 500, 1)).toBeCloseTo(1);
    expect(feed(510, 750, 0)).toBeCloseTo(0.5);
    expect(feed(760, 1000, 0)).toBe(0);
    expect(createEnvelope(100)(0, 1)).toBe(0);
    const source = waveSource();
    source.amplitude = 64;
    const { result } = renderHook(() => useAudioLevel(source));
    frames(16);
    expect(result.current).toBeGreaterThan(0.4);
    expect(result.current).toBeLessThan(0.6);
    frames(20);
    expect(result.current).toBe(1);
    source.amplitude = 0;
    frames(16);
    expect(result.current).toBeGreaterThan(0.4);
    expect(result.current).toBeLessThan(0.6);
    frames(20);
    expect(result.current).toBe(0);
  });
});
