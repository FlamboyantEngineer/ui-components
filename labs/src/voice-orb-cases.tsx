import { type CSSProperties, useEffect, useState } from 'react';
import { ColorField } from '../../src/components/color-field/color-field.js';
import { Cluster, Stack } from '../../src/components/layout/layout.js';
import {
  createEnvelope,
  VoiceOrb,
  type VoiceOrbPattern,
  type VoiceOrbState,
} from '../../src/components/voice-orb/index.js';
import { namesOf, StateMatrix } from './chrome/index.js';

export const patterns = [
  'swirl',
  'breathe',
  'ripple',
  'wave',
] as const satisfies readonly VoiceOrbPattern[];
export const states = [
  'idle',
  'listening',
  'thinking',
  'speaking',
] as const satisfies readonly VoiceOrbState[];

/** Color sets a host might pick; the first is the reference sheet's own. */
const palettes = {
  Default: undefined,
  Sunset: ['#f97316', '#ec4899', '#facc15'],
  Forest: ['#15803d', '#0ea5e9', '#84cc16'],
  Ink: ['#334155', '#64748b', '#94a3b8'],
} as const;

/** The three orb colors as the custom properties the reference sheet reads. */
function colorStyle(colors: readonly string[] | undefined): CSSProperties | undefined {
  if (!colors) return undefined;
  const [first, second, third] = colors;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React types custom properties as unknown keys; the values are colors
  return {
    '--ref-voice-orb-color-1': first,
    '--ref-voice-orb-color-2': second,
    '--ref-voice-orb-color-3': third,
  } as CSSProperties;
}

/**
 * A made-up voice: syllables a few per second, louder and quieter, with a pause every few seconds,
 * through the half-second envelope useAudioLevel gives a real one.
 * `paused` holds it still, as the screenshots need.
 */
export function useSpeechLevel(isOn = true) {
  const [level, setLevel] = useState(0);
  const paused = new URLSearchParams(window.location.search).has('still');
  useEffect(() => {
    if (!isOn || paused) return undefined;
    let frame = 0;
    const envelope = createEnvelope(500);
    const tick = (time: number) => {
      const seconds = time / 1000;
      const phrase = seconds % 4 < 3 ? 1 : 0;
      const syllable = Math.abs(Math.sin(seconds * 7)) * (0.55 + 0.45 * Math.sin(seconds * 1.7));
      // Speech rarely fills the range: raise its envelope, as useAudioLevel's gain does.
      const heard = Math.min(1, 2 * envelope(time, phrase * syllable));
      setLevel(Math.round(heard * 50) / 50);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isOn, paused]);
  if (!isOn) return 0;
  return paused ? 0.6 : level;
}

export function levelFor(state: VoiceOrbState, speech: number) {
  if (state === 'idle') return 0;
  if (state === 'thinking') return 0.15;
  return speech;
}

export function MatrixDemo() {
  const speech = useSpeechLevel();
  return (
    <div data-lab-demo="matrix">
      <StateMatrix
        axes={{ pattern: patterns, state: states }}
        render={({ pattern, state }) => (
          <VoiceOrb
            label={`${pattern}, ${state}`}
            pattern={pattern}
            state={state}
            level={levelFor(state, speech)}
          />
        )}
      />
    </div>
  );
}

export function SizesDemo() {
  const speech = useSpeechLevel();
  return (
    <Cluster space="lg" align="center" data-lab-demo="sizes">
      <VoiceOrb label="Small" size="sm" state="speaking" level={speech} />
      <VoiceOrb label="Medium" size="md" state="speaking" level={speech} />
      <VoiceOrb label="Large" size="lg" state="speaking" level={speech} />
    </Cluster>
  );
}

export function ColorsDemo() {
  const speech = useSpeechLevel();
  const [custom, setCustom] = useState<readonly [string, string, string]>([
    '#7c3aed',
    '#06b6d4',
    '#f43f5e',
  ]);
  const setCustomColor = (index: 0 | 1 | 2, value: string | null) => {
    if (!value) return;
    setCustom(([first, second, third]) => [
      index === 0 ? value : first,
      index === 1 ? value : second,
      index === 2 ? value : third,
    ]);
  };
  return (
    <Stack space="md" data-lab-demo="colors">
      <Cluster space="lg" align="center">
        {namesOf(palettes).map((name) => (
          <Stack key={name} space="xs" align="center">
            <div style={colorStyle(palettes[name])}>
              <VoiceOrb label={`${name} colors`} state="speaking" level={speech} />
            </div>
            <span>{name}</span>
          </Stack>
        ))}
      </Cluster>
      <Cluster space="lg" align="center">
        <div style={colorStyle(custom)}>
          <VoiceOrb label="Your colors" size="lg" state="speaking" pattern="wave" level={speech} />
        </div>
        <Stack space="sm">
          <ColorField
            label="First color"
            value={custom[0]}
            onChange={(value) => setCustomColor(0, value)}
          />
          <ColorField
            label="Second color"
            value={custom[1]}
            onChange={(value) => setCustomColor(1, value)}
          />
          <ColorField
            label="Third color"
            value={custom[2]}
            onChange={(value) => setCustomColor(2, value)}
          />
        </Stack>
      </Cluster>
    </Stack>
  );
}
