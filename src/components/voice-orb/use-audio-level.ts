'use client';

// Reads how loud a sound is, frame by frame, from an analyser the host connects (UIC-VOICE-ORB-3).

import { useEffect, useState } from 'react';
import { getOwnerWindow } from '../../utils/owner-window.js';

/**
 * What the hook reads of a Web Audio `AnalyserNode`: its window and its waveform. The host makes
 * the node, connects its microphone or its speech to it and owns both.
 */
export interface AudioLevelSource {
  readonly fftSize: number;
  getByteTimeDomainData(array: Uint8Array<ArrayBuffer>): void;
}

export interface AudioLevelOptions {
  /** How much louder a level must read to show, so silence stays still. Defaults to 0.02. */
  floor?: number | undefined;
  /** Multiplies the loudness before it is clamped to 1, since speech rarely fills the range. Defaults to 3. */
  gain?: number | undefined;
}

/** A level rises at once and falls by this share of the gap each frame, so it does not flicker. */
const release = 0.2;
/** A change smaller than this changes nothing, so a steady sound renders nothing new. */
const step = 0.01;

/** The loudness of one window of a waveform: its root mean square, from 0 to 1. */
export function measureLevel(
  samples: Uint8Array,
  { floor = 0.02, gain = 3 }: AudioLevelOptions = {},
) {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const sample of samples) {
    const centred = (sample - 128) / 128;
    sum += centred * centred;
  }
  const loudness = Math.sqrt(sum / samples.length);
  return loudness < floor ? 0 : Math.min(1, loudness * gain);
}

/** The next level shown: up at once, down gradually, and settled once within a step. */
export function followLevel(shown: number, heard: number): number {
  if (heard >= shown || shown - heard < step) return heard;
  return shown - (shown - heard) * release;
}

/**
 * How loud `source` sounds, from 0 to 1, read once a frame while there is one; 0 without. It rises
 * at once and falls gradually, for a `VoiceOrb` or a meter to show.
 */
export function useAudioLevel(
  source: AudioLevelSource | undefined,
  options: AudioLevelOptions = {},
): number {
  const [heard, setHeard] = useState<{ source?: AudioLevelSource; level: number }>({ level: 0 });
  const { floor, gain } = options;
  useEffect(() => {
    if (!source) return undefined;
    const view = getOwnerWindow(undefined);
    const samples = new Uint8Array(source.fftSize);
    let shown = 0;
    let rendered = 0;
    let frame = 0;
    const read = () => {
      source.getByteTimeDomainData(samples);
      shown = followLevel(shown, measureLevel(samples, { floor, gain }));
      if (Math.abs(shown - rendered) >= step || (shown === 0 && rendered !== 0)) {
        rendered = shown;
        setHeard({ source, level: shown });
      }
      frame = view.requestAnimationFrame(read);
    };
    frame = view.requestAnimationFrame(read);
    return () => view.cancelAnimationFrame(frame);
  }, [source, floor, gain]);
  return source && heard.source === source ? heard.level : 0;
}
