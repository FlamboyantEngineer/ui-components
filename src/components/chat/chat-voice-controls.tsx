'use client';

// The buttons of a voice session's bar, each shown by what the provider can do and disabled with
// its reason (UIC-CHAT-VOICE-3.3, 3.8).

import { CloseGlyph, HandRaisedGlyph, RefreshGlyph } from '../../core/glyphs.js';
import type { ChatVoiceStrings } from '../../core/strings/chat-voice.js';
import {
  HangUpGlyph,
  MicrophoneGlyph,
  MicrophoneMutedGlyph,
  SpeakerGlyph,
  SpeakerMutedGlyph,
} from '../../core/view-glyphs.js';
import { Button } from '../button/button.js';
import type { IconSource } from '../icon/icon.js';
import { barHooks } from './chat-voice-hooks.js';
import {
  type ChatVoiceRequest,
  type ChatVoiceSupport,
  type ChatVoiceView,
  disabledReason,
  isVoiceActive,
} from './chat-voice-model.js';
import { closedMicrophone } from './chat-voice-words.js';

/** A small icon button of the bar, disabled with its reason, which its tooltip says. */
interface BarControl {
  key: string;
  icon: IconSource;
  label: string;
  why?: string | undefined;
  tooltip?: string | undefined;
  /** Works in a disabled chat too: ending and dismissing. */
  isAlwaysEnabled?: boolean | undefined;
  tone?: 'danger' | undefined;
  isPending?: boolean | undefined;
  request: ChatVoiceRequest;
}

/** Whether a capability shows a control while the session is open. */
function shows(support: ChatVoiceSupport | undefined, isActive: boolean): boolean {
  return isActive && support !== undefined;
}

/** Mute microphone, which rests while the microphone does not hear anyway. */
function microphoneControl(voice: ChatVoiceView, strings: ChatVoiceStrings): BarControl {
  const { status } = voice;
  const support = voice.setup.capabilities?.microphoneMute;
  const isMuted = status.microphone === 'muted';
  const hears = isMuted || status.microphone === 'capturing';
  const ending = status.state === 'ending' ? strings.chatVoiceNotConnected : undefined;
  return {
    key: 'microphone',
    icon: isMuted ? MicrophoneMutedGlyph : MicrophoneGlyph,
    label: strings.chatVoiceMuteMicrophone(isMuted),
    why:
      disabledReason(support) ?? ending ?? (hears ? undefined : closedMicrophone(status, strings)),
    request: { type: 'mute-microphone', isMuted: !isMuted },
  };
}

/** The mute and interrupt controls of an open session. */
function sessionControls(voice: ChatVoiceView, strings: ChatVoiceStrings): BarControl[] {
  const { status } = voice;
  const offered = voice.setup.capabilities ?? {};
  const isActive = isVoiceActive(status.state);
  const ending = status.state === 'ending' ? strings.chatVoiceNotConnected : undefined;
  const controls: BarControl[] = [];
  if (shows(offered.microphoneMute, isActive)) controls.push(microphoneControl(voice, strings));
  if (shows(offered.speakerMute, isActive))
    controls.push({
      key: 'speaker',
      icon: status.isSpeakerMuted ? SpeakerMutedGlyph : SpeakerGlyph,
      label: strings.chatVoiceMuteSpeaker(status.isSpeakerMuted),
      why: disabledReason(offered.speakerMute) ?? ending,
      request: { type: 'mute-speaker', isMuted: !status.isSpeakerMuted },
    });
  if (shows(offered.interruption, isActive))
    controls.push({
      key: 'interrupt',
      icon: HandRaisedGlyph,
      label: strings.chatVoiceInterrupt,
      tooltip: strings.chatVoiceInterruptNote,
      why:
        disabledReason(offered.interruption) ??
        ending ??
        (status.isAssistantSpeaking ? undefined : strings.chatVoiceNotSpeaking),
      request: { type: 'interrupt' },
    });
  return controls;
}

/** Reconnect while reconnecting, or start again after the session ended by itself. */
function retryControl(voice: ChatVoiceView, strings: ChatVoiceStrings): BarControl | undefined {
  const { state } = voice.status;
  if (state === 'reconnecting')
    return {
      key: 'retry',
      icon: RefreshGlyph,
      label: strings.chatVoiceReconnect,
      request: { type: 'retry' },
    };
  if (state !== 'disconnected' && state !== 'failed') return undefined;
  return {
    key: 'retry',
    icon: RefreshGlyph,
    label: strings.chatVoiceTryAgain,
    why: voice.setup.unavailable,
    request: { type: 'retry' },
  };
}

/** The controls before the options: the mutes, Interrupt speech, and Reconnect or Start again. */
export function leadingControls(voice: ChatVoiceView, strings: ChatVoiceStrings): BarControl[] {
  const retry = retryControl(voice, strings);
  return [...sessionControls(voice, strings), ...(retry ? [retry] : [])];
}

/** Dismiss with an error or once the session ended, and End while it is open. */
export function closingControls(voice: ChatVoiceView, strings: ChatVoiceStrings): BarControl[] {
  const { status } = voice;
  const isActive = isVoiceActive(status.state);
  const controls: BarControl[] = [];
  if (!isActive || status.error !== undefined)
    controls.push({
      key: 'dismiss',
      icon: CloseGlyph,
      label: strings.chatVoiceDismiss,
      isAlwaysEnabled: true,
      request: { type: 'dismiss-error' },
    });
  if (isActive)
    controls.push({
      key: 'end',
      icon: HangUpGlyph,
      label: strings.chatVoiceEnd,
      isAlwaysEnabled: true,
      tone: 'danger',
      isPending: status.state === 'ending',
      request: { type: 'end' },
    });
  return controls;
}

export function BarButton({
  control,
  isDisabled,
  onRequest,
}: {
  control: BarControl;
  isDisabled: boolean;
  onRequest: (request: ChatVoiceRequest) => void;
}) {
  const isOff = (isDisabled && !control.isAlwaysEnabled) || control.why !== undefined;
  return (
    <Button
      variant="ghost"
      size="sm"
      icon={control.icon}
      label={control.label}
      className={control.tone === 'danger' ? barHooks.slotClass('end') : undefined}
      tooltip={control.why ?? control.tooltip}
      isDisabled={isOff}
      isPending={control.isPending}
      focusableWhenDisabled
      onPress={() => onRequest(control.request)}
    />
  );
}

/** Each side's glyph and meter; the microphone's glyph is struck through unless it captures. */
