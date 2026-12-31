'use client';

// A round, animated picture of a voice that grows with how loud it is (UIC-VOICE-ORB-1, 2).

import type { CSSProperties } from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import { usePrefersReducedMotion } from '../../utils/prefers-reduced-motion.js';
import { voiceOrbHooks as hooks } from './voice-orb-hooks.js';

/** What the voice is doing, which sets the orb's pace. */
export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

/**
 * How the orb moves: `breathe` swells and settles, `ripple` sends rings out, `swirl` turns its
 * colors around the middle, `wave` lets its edge wobble.
 */
export type VoiceOrbPattern = 'breathe' | 'ripple' | 'swirl' | 'wave';

export type VoiceOrbSize = 'sm' | 'md' | 'lg';

export interface VoiceOrbProps extends RefProps<HTMLDivElement>, BaseProps {
  /** Names the picture, such as "Assistant's voice". */
  label: string;
  /** How loud the voice is now, from 0 to 1; out-of-range and bad numbers are clamped to silence. */
  level?: number | undefined;
  /** What the voice is doing. Defaults to `idle`. */
  state?: VoiceOrbState | undefined;
  /** How the orb moves. Defaults to `swirl`. */
  pattern?: VoiceOrbPattern | undefined;
  /** Defaults to `md`. */
  size?: VoiceOrbSize | undefined;
}

/** The colored shapes inside the orb, for the stylesheet to move. */
const blobs = [0, 1, 2] as const;
/** The rings around the orb, drawn by the `ripple` pattern. */
const rings = [0, 1] as const;
/** Under reduced motion, a level over this shows as a steady half, so the orb does not pulse. */
const quietLevel = 0.05;

/**
 * The level an orb draws: the given one between 0 and 1, silence for a bad number, and under
 * reduced motion a steady half while the voice is heard, so it does not pulse by itself.
 */
export function toOrbLevel(level: number | undefined, isReduced: boolean): number {
  if (level === undefined || !Number.isFinite(level)) return 0;
  const clamped = Math.min(1, Math.max(0, level));
  if (isReduced) return clamped > quietLevel ? 0.5 : 0;
  return clamped;
}

/**
 * A round picture of a voice (UIC-VOICE-ORB-1): an image named by `label` whose colored shapes
 * move by `pattern`, at a pace set by `state`, and swell with `level`. The level is the measured
 * property `--ui-voice-orb-level`, from 0 to 1. Its colors and motion belong to the stylesheet;
 * the reference one takes three colors from `--ref-voice-orb-color-1` to `-3`.
 */
export function VoiceOrb(props: VoiceOrbProps) {
  const {
    label,
    level,
    state = 'idle',
    pattern = 'swirl',
    size = 'md',
    className,
    id,
    ref,
  } = props;
  const isReduced = usePrefersReducedMotion();
  const drawn = toOrbLevel(level, isReduced);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React types custom properties as unknown keys; the value is a plain number
  const style = { '--ui-voice-orb-level': String(drawn) } as CSSProperties;
  return (
    <div
      {...hooks.root({ className, props, data: { state, pattern, size } })}
      ref={ref}
      id={id}
      role="img"
      aria-label={label}
      style={style}
    >
      {rings.map((ring) => (
        <span key={`ring-${ring}`} {...hooks.slot('ring')} />
      ))}
      <span {...hooks.slot('body')}>
        {blobs.map((blob) => (
          <span key={blob} {...hooks.slot('blob')} />
        ))}
        <span {...hooks.slot('glint')} />
      </span>
    </div>
  );
}
