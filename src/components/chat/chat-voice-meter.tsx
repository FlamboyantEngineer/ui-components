'use client';

// A voice's level as five small bars, and the turns being spoken (UIC-CHAT-VOICE-3.5, 4.2).

import type { CSSProperties } from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatVoiceStrings } from '../../core/strings/index.js';
import { usePrefersReducedMotion } from '../../utils/prefers-reduced-motion.js';
import { meterHooks, turnsHooks } from './chat-voice-hooks.js';
import type { ChatVoiceTurn } from './chat-voice-model.js';

/** The bars of a meter, each as tall as its share of the level. */
const meterBars = [0, 1, 2, 3, 4] as const;
/** The level drawn while only the activity is known, or the level under reduced motion. */
const steadyLevel = 0.6;
/** A level under this is silence under reduced motion. */
const quietLevel = 0.05;

export interface ChatVoiceMeterProps extends RefProps<HTMLSpanElement>, BaseProps {
  /** Names the side it measures, such as "Your voice". */
  label: string;
  /** How loud the side is, from 0 to 1. Without it the meter is at rest, or steady while `isSpeaking`. */
  level?: number | undefined;
  /** The side speaks now. */
  isSpeaking?: boolean | undefined;
}

/**
 * The level a meter draws: the given level, steady when only the activity is known, and under
 * reduced motion steady or at rest, so it does not pulse by itself. A bad number is silence.
 */
export function toMeterLevel(
  level: number | undefined,
  isSpeaking: boolean,
  isReduced: boolean,
): number {
  if (level === undefined) return isSpeaking ? steadyLevel : 0;
  if (!Number.isFinite(level)) return 0;
  if (isReduced) return level > quietLevel ? steadyLevel : 0;
  return Math.min(1, Math.max(0, level));
}

/**
 * Five small bars that rise with a voice's level (UIC-CHAT-VOICE-3.5). The level is the measured
 * property `--ui-chat-voice-level`, from 0 to 1, for the stylesheet to size the bars by. Assistive
 * technology reads its name and `data-speaking`, never the level.
 */
export function ChatVoiceMeter(props: ChatVoiceMeterProps) {
  const { label, level, isSpeaking = false, className, id, ref } = props;
  const isReduced = usePrefersReducedMotion();
  const drawn = toMeterLevel(level, isSpeaking, isReduced);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React types custom properties as unknown keys; the value is a plain number
  const style = { '--ui-chat-voice-level': String(drawn) } as CSSProperties;
  return (
    <span
      {...meterHooks.root({ className, props, data: { speaking: isSpeaking } })}
      ref={ref}
      id={id}
      role="img"
      aria-label={label}
      style={style}
    >
      {meterBars.map((bar) => (
        <span key={bar} {...meterHooks.slot('bar')} />
      ))}
    </span>
  );
}

export interface ChatVoiceTurnsProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The turns being spoken, in the order they began. */
  turns: readonly ChatVoiceTurn[];
}

/**
 * The turns being spoken, faded, each with "Hearing you…" or "Speaking…" (UIC-CHAT-VOICE-4.2).
 * They are no messages: they have no commands, announce nothing and mark nothing unread.
 */
export function ChatVoiceTurns(props: ChatVoiceTurnsProps) {
  const { turns, className, id, ref } = props;
  const strings = useText(chatVoiceStrings);
  if (turns.length === 0) return null;
  return (
    <div {...turnsHooks.root({ className, props })} ref={ref} id={id} aria-hidden="true">
      {turns.map((turn) => (
        <div key={turn.id} {...turnsHooks.slot('turn', { role: turn.role })}>
          <span {...turnsHooks.slot('status')}>
            {turn.role === 'user' ? strings.chatVoiceHearing : strings.chatVoiceSpeaking}
          </span>
          {turn.text ? <span {...turnsHooks.slot('text')}>{turn.text}</span> : null}
        </div>
      ))}
    </div>
  );
}
