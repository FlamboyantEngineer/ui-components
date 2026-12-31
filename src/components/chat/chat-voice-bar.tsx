'use client';

// The bar of a voice session: who speaks, how it stands, and its controls (UIC-CHAT-VOICE-3.3 to
// 3.6, 4.5).

import { type FocusEvent, useLayoutEffect, useRef } from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import type { ChatVoiceStrings } from '../../core/strings/chat-voice.js';
import { chatVoiceStrings } from '../../core/strings/index.js';
import {
  MicrophoneGlyph,
  MicrophoneMutedGlyph,
  SpeakerGlyph,
  SpeakerMutedGlyph,
} from '../../core/view-glyphs.js';
import { isFocusLost } from '../../utils/composed-focus.js';
import { isHTMLElement, isNode } from '../../utils/is-element.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { ActivityAnnouncer } from './activity-announcer.js';
import { BarButton, closingControls, leadingControls } from './chat-voice-controls.js';
import { barHooks } from './chat-voice-hooks.js';
import { ChatVoiceMenu } from './chat-voice-menu.js';
import { ChatVoiceMeter } from './chat-voice-meter.js';
import { type ChatVoiceView, isVoiceActive } from './chat-voice-model.js';
import {
  needsMicrophone,
  voiceAnnouncement,
  voiceHeadline,
  voiceShared,
  voiceUsageLine,
} from './chat-voice-words.js';

function BarMeters({ voice, strings }: { voice: ChatVoiceView; strings: ChatVoiceStrings }) {
  const { status } = voice;
  const offered = voice.setup.capabilities ?? {};
  const hears = status.microphone === 'capturing';
  const sides = [
    {
      key: 'input',
      icon: hears ? MicrophoneGlyph : MicrophoneMutedGlyph,
      label: strings.chatVoiceInputMeter,
      level: offered.inputActivity === 'available' && hears ? status.inputLevel : undefined,
      isSpeaking: hears && status.isUserSpeaking,
    },
    {
      key: 'output',
      icon: status.isSpeakerMuted ? SpeakerMutedGlyph : SpeakerGlyph,
      label: strings.chatVoiceOutputMeter,
      level: offered.outputActivity === 'available' ? status.outputLevel : undefined,
      isSpeaking: status.isAssistantSpeaking,
    },
  ];
  return (
    <span {...barHooks.slot('meters')}>
      {sides.map((side) => {
        return (
          <span key={side.key} {...barHooks.slot('side', { side: side.key })}>
            <Glyph icon={side.icon} className={barHooks.slotClass('glyph')} />
            <ChatVoiceMeter label={side.label} level={side.level} isSpeaking={side.isSpeaking} />
          </span>
        );
      })}
    </span>
  );
}

/** The meters with the headline, then the error, the latest work and what is shared and used. */
function BarWords({ voice, strings }: { voice: ChatVoiceView; strings: ChatVoiceStrings }) {
  const { status } = voice;
  const isActive = isVoiceActive(status.state);
  const quiet = [...voiceShared(status, strings)];
  const usage = voiceUsageLine(status.metrics, strings);
  if (usage) quiet.push(usage);
  const latest = status.progress.at(-1);
  const more = status.progress.length - 1;
  const isDanger = needsMicrophone(status) || !isActive;
  return (
    <div {...barHooks.slot('words')}>
      {/* The words are for the eye: the announcer reads what changed, and nothing over the voices. */}
      <div {...barHooks.slot('line')}>
        {isActive ? <BarMeters voice={voice} strings={strings} /> : null}
        <span
          {...barHooks.slot('headline', { tone: isDanger ? 'danger' : 'neutral' })}
          aria-hidden="true"
        >
          {voiceHeadline(status, strings, true)}
        </span>
      </div>
      {status.error === undefined ? null : (
        <div {...barHooks.slot('error')} aria-hidden="true">
          {status.error}
        </div>
      )}
      {latest ? (
        <div {...barHooks.slot('progress')}>
          <Spinner size="sm" className={barHooks.slotClass('spinner')} />
          <span>
            {more > 0 ? `${latest.text} ${strings.chatVoiceMoreTasks(more)}` : latest.text}
          </span>
        </div>
      ) : null}
      {quiet.length === 0 ? null : <div {...barHooks.slot('quiet')}>{quiet.join(' · ')}</div>}
    </div>
  );
}

/**
 * Keeps the focus among the controls: when the focused one goes, the last one takes it, and when
 * the whole bar goes, `onFocusGone` is told so the chat can take it (UIC-CHAT-VOICE-3.3, 4.5).
 */
function useFocusHandoff(isShown: boolean, onFocusGone: (() => void) | undefined) {
  const controlsRef = useRef<HTMLDivElement>(null);
  const focused = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = focused.current;
    if (!element || element.isConnected) return;
    focused.current = null;
    // Only a focus that was lost with its control is handed on.
    if (!isFocusLost(element)) return;
    const buttons = controlsRef.current?.querySelectorAll<HTMLElement>('button') ?? [];
    const last = Array.from(buttons).at(-1);
    if (isShown && last) {
      last.focus();
      focused.current = last;
    } else if (!isShown) onFocusGone?.();
  });
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    if (isHTMLElement(event.target)) focused.current = event.target;
  };
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    // Focus that moves elsewhere leaves nothing to hand on; a control that unmounts keeps its mark.
    const next = event.relatedTarget;
    if (isNode(next) && !controlsRef.current?.contains(next)) focused.current = null;
  };
  return { controlsRef, onFocus, onBlur };
}

export interface ChatVoiceBarProps extends RefProps<HTMLDivElement>, BaseProps {
  voice: ChatVoiceView;
  /** Refuses every control but End voice and Dismiss. */
  isDisabled?: boolean | undefined;
  /** Called when the bar goes while the focus was in it, for the host to place the focus. */
  onFocusGone?: (() => void) | undefined;
}

/**
 * The status and the controls of a voice session in a compact bar (UIC-CHAT-VOICE-3.3): a meter for
 * each side, what the session does, the error, the latest work with how many more there are, what
 * is shared and used; then mute microphone, mute speaker, Interrupt speech, Reconnect now while
 * reconnecting, the options, Dismiss voice error with an error, and End voice. After a
 * disconnection or a failure they are Start voice again and Dismiss. While voice is off without an
 * error it renders nothing. Changes are announced politely, at most once every two seconds; who
 * speaks, the levels, the work and the usage are not.
 */
export function ChatVoiceBar(props: ChatVoiceBarProps) {
  const { voice, isDisabled = false, onFocusGone, className, id, ref } = props;
  const strings = useText(chatVoiceStrings);
  const { status } = voice;
  const isShown = status.state !== 'off' || status.error !== undefined;
  const focus = useFocusHandoff(isShown, onFocusGone);
  // Voice that was never on says nothing.
  const announcement =
    status.state === 'off' && status.error === undefined ? '' : voiceAnnouncement(status, strings);
  const isActive = isVoiceActive(status.state);
  const leading = leadingControls(voice, strings);
  const closing = closingControls(voice, strings);
  return (
    <>
      <ActivityAnnouncer message={announcement} />
      {isShown ? (
        <div
          {...barHooks.root({ className, props, data: { state: status.state } })}
          ref={ref}
          id={id}
          role="group"
          aria-label={strings.chatVoiceOptions}
        >
          <BarWords voice={voice} strings={strings} />
          <div
            ref={focus.controlsRef}
            {...barHooks.slot('controls')}
            onFocus={focus.onFocus}
            onBlur={focus.onBlur}
          >
            {leading.map((control) => (
              <BarButton
                key={control.key}
                control={control}
                isDisabled={isDisabled}
                onRequest={voice.onRequest}
              />
            ))}
            {isActive ? <ChatVoiceMenu voice={voice} isDisabled={isDisabled} /> : null}
            {closing.map((control) => (
              <BarButton
                key={control.key}
                control={control}
                isDisabled={isDisabled}
                onRequest={voice.onRequest}
              />
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
