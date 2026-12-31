'use client';

// Reads how loud a sound is, frame by frame, from an analyser the host connects (UIC-VOICE-ORB-3).

import { useEffect, useState } from 'react';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { type AudioLevelOptions, createEnvelope, measureLevel } from './audio-level.js';

/**
 * What the hook reads of a Web Audio `AnalyserNode`: its window and its waveform. The host makes
 * the node, connects its microphone or its speech to it and owns both.
 */
export interface AudioLevelSource {
  readonly fftSize: number;
  getByteTimeDomainData(array: Uint8Array<ArrayBuffer>): void;
}

/** A change smaller than this renders only once the level holds still, so a steady sound renders nothing new. */
const step = 0.01;

/**
 * How loud `source` sounds, from 0 to 1, read once a frame while there is one; 0 without. It is
 * the envelope of the loudness over `window` milliseconds, for a `VoiceOrb` or a meter to show.
 */
export function useAudioLevel(
  source: AudioLevelSource | undefined,
  options: AudioLevelOptions = {},
): number {
  const [heard, setHeard] = useState<{ source?: AudioLevelSource; level: number }>({ level: 0 });
  const { floor, gain, window } = options;
  useEffect(() => {
    if (!source) return undefined;
    const view = getOwnerWindow(undefined);
    const samples = new Uint8Array(source.fftSize);
    const envelope = createEnvelope(window);
    let rendered = 0;
    let previous = 0;
    let frame = 0;
    const read = (time: number) => {
      source.getByteTimeDomainData(samples);
      const shown = envelope(time, measureLevel(samples, { floor, gain }));
      const isSettled = shown === previous && shown !== rendered;
      previous = shown;
      if (Math.abs(shown - rendered) >= step || isSettled) {
        rendered = shown;
        setHeard({ source, level: shown });
      }
      frame = view.requestAnimationFrame(read);
    };
    frame = view.requestAnimationFrame(read);
    return () => view.cancelAnimationFrame(frame);
  }, [source, floor, gain, window]);
  return source && heard.source === source ? heard.level : 0;
}
