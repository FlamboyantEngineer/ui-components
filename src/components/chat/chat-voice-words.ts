// What the voice controls say of a session (UIC-CHAT-VOICE-3.3, 3.4, 3.6).

import type { ChatVoiceStrings } from '../../core/strings/chat-voice.js';
import { type ChatVoiceMetrics, type ChatVoiceStatus, isVoiceActive } from './chat-voice-model.js';

/** What the microphone does, where that is worth saying. */
function microphoneNote(status: ChatVoiceStatus, strings: ChatVoiceStrings): string | undefined {
  const { microphone } = status;
  return microphone === 'capturing' ? undefined : strings.chatVoiceMicrophoneNote(microphone);
}

/** Whether the session cannot hear the reader for a reason they have to see to. */
export function needsMicrophone(status: ChatVoiceStatus): boolean {
  return (
    isVoiceActive(status.state) &&
    (status.microphone === 'denied' || status.microphone === 'missing')
  );
}

/** Why the microphone cannot be muted: it does not hear anyway. */
export function closedMicrophone(status: ChatVoiceStatus, strings: ChatVoiceStrings): string {
  return microphoneNote(status, strings) ?? strings.chatVoiceNotConnected;
}

/** The words of a live session and whether they are a note about the microphone. */
interface LiveWords {
  words: string;
  isNote: boolean;
}

/** The live session's words: who speaks, else what the microphone does, else listening. */
function liveWords(
  status: ChatVoiceStatus,
  strings: ChatVoiceStrings,
  isSpeaking: boolean,
): LiveWords {
  const hears = isSpeaking && status.isUserSpeaking && status.microphone === 'capturing';
  const answers = isSpeaking && status.isAssistantSpeaking;
  if (hears || answers) return { words: strings.chatVoiceSpeakers(hears, answers), isNote: false };
  const note = microphoneNote(status, strings);
  return note
    ? { words: note, isNote: true }
    : { words: strings.chatVoiceState('live'), isNote: false };
}

/**
 * The bar's line. `isSpeaking` adds who speaks, which is for the eye: it changes too often to be
 * read out over the very voices it is about.
 */
export function voiceHeadline(
  status: ChatVoiceStatus,
  strings: ChatVoiceStrings,
  isSpeaking: boolean,
): string {
  const { state } = status;
  const note = microphoneNote(status, strings);
  switch (state) {
    case 'off':
    case 'ending':
    case 'disconnected':
    case 'failed':
      return strings.chatVoiceState(state);
    case 'connecting':
      return (status.microphone === 'off' ? undefined : note) ?? strings.chatVoiceState(state);
    case 'live': {
      const live = liveWords(status, strings, isSpeaking);
      return live.isNote || !note ? live.words : strings.chatVoiceHeadline(live.words, note);
    }
    case 'standby':
    case 'reconnecting':
      return note
        ? strings.chatVoiceHeadline(strings.chatVoiceState(state), note)
        : strings.chatVoiceState(state);
  }
}

/** What is shared besides the voice. */
export function voiceShared(status: ChatVoiceStatus, strings: ChatVoiceStrings): string[] {
  const shared: string[] = [];
  if (status.isCameraShared) shared.push(strings.chatVoiceCameraShared);
  if (status.isScreenShared) shared.push(strings.chatVoiceScreenShared);
  return shared;
}

/**
 * What a screen reader hears when it changes: the state, the microphone, what is shared and what
 * went wrong, never a level or who speaks.
 */
export function voiceAnnouncement(status: ChatVoiceStatus, strings: ChatVoiceStrings): string {
  const words = [voiceHeadline(status, strings, false), ...voiceShared(status, strings)];
  if (status.isSpeakerMuted) words.push(strings.chatVoiceSpeakerMuted);
  if (status.error !== undefined) words.push(status.error);
  return words.join('. ');
}

/** Seconds as a clock: 2:05, 1:02:05. */
function voiceClock(seconds: number): string {
  const whole = Math.floor(Math.max(0, seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const rest = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** The estimate as it reads, with more digits while it is small. */
function voiceCost(metrics: ChatVoiceMetrics, strings: ChatVoiceStrings): string | undefined {
  const { cost } = metrics;
  if (!cost || !Number.isFinite(cost.amount)) return undefined;
  const digits = Math.abs(cost.amount) < 0.1 ? 4 : 2;
  return strings.chatVoiceCost(cost.amount.toFixed(digits), cost.currency);
}

function voiceTimes(metrics: ChatVoiceMetrics, strings: ChatVoiceStrings): string[] {
  const times: [number | undefined, 'active' | 'standby'][] = [
    [metrics.activeSeconds, 'active'],
    [metrics.standbySeconds, 'standby'],
  ];
  return times.flatMap(([seconds, kind]) =>
    seconds !== undefined && Number.isFinite(seconds)
      ? [strings.chatVoiceTime(voiceClock(seconds), kind)]
      : [],
  );
}

/** What the session used, on a line: the times and the estimate, as far as they are known. */
export function voiceUsageLine(
  metrics: ChatVoiceMetrics,
  strings: ChatVoiceStrings,
): string | undefined {
  const known = [...voiceTimes(metrics, strings)];
  const cost = voiceCost(metrics, strings);
  if (cost) known.push(cost);
  return known.length > 0 ? known.join(' · ') : undefined;
}

/** Tokens of one kind, in and out, when either is known. */
function voiceTokens(
  [kind, input, output]: [kind: 'audio' | 'text', input?: number, output?: number],
  strings: ChatVoiceStrings,
): string[] {
  return input === undefined && output === undefined
    ? []
    : [strings.chatVoiceTokens(kind, input, output)];
}

/** Everything known of what the session used, a line each. */
export function voiceUsageDetails(metrics: ChatVoiceMetrics, strings: ChatVoiceStrings): string[] {
  const lines = [
    ...voiceTimes(metrics, strings),
    ...voiceTokens(['audio', metrics.inputAudioTokens, metrics.outputAudioTokens], strings),
    ...voiceTokens(['text', metrics.inputTextTokens, metrics.outputTextTokens], strings),
    ...(metrics.other ?? []).map(([name, value]) => `${name}: ${value}`),
  ];
  const cost = voiceCost(metrics, strings);
  if (cost) lines.push(cost);
  if (metrics.cost?.note) lines.push(metrics.cost.note);
  return lines;
}
