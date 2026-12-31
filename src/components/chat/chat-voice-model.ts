// What a voice session is made of, as plain data: what the host offers, what the reader asks for,
// what the host reports and what the controls show (UIC-CHAT-VOICE-1). No provider is named:
// what one can do is told by capabilities.

/**
 * Where a voice session stands. Speaking is no state: the reader and the assistant can speak at
 * once, and the microphone and the assistant's work have their own fields.
 */
export type ChatVoiceState =
  'off' | 'connecting' | 'live' | 'standby' | 'reconnecting' | 'ending' | 'disconnected' | 'failed';

/** What the microphone does, as the host reports it: never inferred from a command. */
export type ChatVoiceMicrophone =
  'off' | 'requesting' | 'capturing' | 'muted' | 'denied' | 'missing';

/**
 * Whether a session can do something: `available`, or disabled with the reason a control shows.
 * Left out, it is hidden and no control shows.
 */
export type ChatVoiceSupport = 'available' | { disabledReason: string };

/** What a session might do, each hidden unless the host says otherwise. */
export interface ChatVoiceCapabilities {
  microphoneMute?: ChatVoiceSupport | undefined;
  speakerMute?: ChatVoiceSupport | undefined;
  interruption?: ChatVoiceSupport | undefined;
  inputDevices?: ChatVoiceSupport | undefined;
  outputDevices?: ChatVoiceSupport | undefined;
  /** The host reports the reader's level, so the meter follows it. */
  inputActivity?: ChatVoiceSupport | undefined;
  /** The host reports the assistant's level. */
  outputActivity?: ChatVoiceSupport | undefined;
  standby?: ChatVoiceSupport | undefined;
  /** Typed text can go into the session (`sendText`). */
  textSteering?: ChatVoiceSupport | undefined;
  taskProgress?: ChatVoiceSupport | undefined;
  renewal?: ChatVoiceSupport | undefined;
  settings?: ChatVoiceSupport | undefined;
  camera?: ChatVoiceSupport | undefined;
  screenShare?: ChatVoiceSupport | undefined;
}

/** One choice of a list, such as a voice or a microphone. */
export interface ChatVoiceOption {
  id: string;
  label: string;
  /** Why it cannot be chosen; set, the option shows disabled with it. */
  disabledReason?: string | undefined;
}

/** A list of options and the chosen one. */
export interface ChatVoiceChoices {
  options: readonly ChatVoiceOption[];
  /** The chosen option's id. */
  selected?: string | undefined;
}

/** What the host offers for voice, with what the reader chose. */
export interface ChatVoiceSetup {
  capabilities?: ChatVoiceCapabilities | undefined;
  providers?: ChatVoiceChoices | undefined;
  models?: ChatVoiceChoices | undefined;
  voices?: ChatVoiceChoices | undefined;
  inputs?: ChatVoiceChoices | undefined;
  outputs?: ChatVoiceChoices | undefined;
  /** Why voice cannot start now; set, the start button is disabled with it. */
  unavailable?: string | undefined;
  /** A note on what happens to the audio, at the end of the voice menu. */
  privacyNote?: string | undefined;
}

/** Who speaks a turn. */
export type ChatVoiceRole = 'user' | 'assistant';

/** What the host is to do. Each comes with the context of its session. */
export type ChatVoiceCommand =
  | {
      type: 'start';
      provider: string | undefined;
      model: string | undefined;
      voice: string | undefined;
      inputDevice: string | undefined;
      outputDevice: string | undefined;
    }
  | { type: 'end' }
  | { type: 'mute-microphone'; isMuted: boolean }
  | { type: 'mute-speaker'; isMuted: boolean }
  | { type: 'interrupt' }
  | { type: 'select-input'; id: string }
  | { type: 'select-output'; id: string }
  | { type: 'select-provider'; id: string }
  | { type: 'select-model'; id: string }
  | { type: 'select-voice'; id: string }
  /** Typed text for the session, which is already the message `messageId` of the conversation. */
  | { type: 'send-text'; messageId: string; text: string }
  | { type: 'open-settings' }
  | { type: 'camera'; isShared: boolean }
  | { type: 'screen-share'; isShared: boolean }
  /** Try a lost connection again now. */
  | { type: 'retry' };

/** What the session used, as far as the provider tells; an unknown figure is left out, not zero. */
export interface ChatVoiceMetrics {
  activeSeconds?: number | undefined;
  standbySeconds?: number | undefined;
  inputAudioTokens?: number | undefined;
  outputAudioTokens?: number | undefined;
  inputTextTokens?: number | undefined;
  outputTextTokens?: number | undefined;
  /** The host's estimate, always called one. */
  cost?: { amount: number; currency: string; note?: string | undefined } | undefined;
  /** Other figures, by name, in the host's words. */
  other?: readonly (readonly [name: string, value: string])[] | undefined;
}

/** What the host reports. */
export type ChatVoiceEvent =
  | { type: 'state'; state: ChatVoiceState }
  | { type: 'microphone'; microphone: ChatVoiceMicrophone }
  | { type: 'speaker-muted'; isMuted: boolean }
  | { type: 'devices'; inputs: ChatVoiceChoices; outputs: ChatVoiceChoices }
  /** Levels from 0 to 1. */
  | { type: 'level'; input: number; output: number }
  | { type: 'activity'; isUserSpeaking: boolean; isAssistantSpeaking: boolean }
  /** More of a turn being spoken. */
  | { type: 'turn-delta'; turn: string; role: ChatVoiceRole; text: string }
  /** A turn being spoken as a whole, which may still change. */
  | { type: 'turn-text'; turn: string; role: ChatVoiceRole; text: string }
  /** A turn that ended: it becomes a message. */
  | {
      type: 'turn-final';
      turn: string;
      role: ChatVoiceRole;
      text: string;
      isInterrupted?: boolean | undefined;
    }
  /** A turn in which nothing was said. */
  | { type: 'turn-dropped'; turn: string }
  /** Speech stopped, and only that. */
  | { type: 'interrupted' }
  /** The words of a task that goes on, or its end without words. */
  | { type: 'progress'; task: string; text?: string | undefined }
  /** Another connection took over: the session and its turns go on. */
  | { type: 'renewed' }
  | { type: 'error'; message: string; isFatal?: boolean | undefined }
  | { type: 'metrics'; metrics: ChatVoiceMetrics }
  | { type: 'camera'; isShared: boolean }
  | { type: 'screen-share'; isShared: boolean };

/** A task that goes on while the session lasts. */
export interface ChatVoiceProgress {
  task: string;
  text: string;
}

/** A turn being spoken: not a message yet. */
export interface ChatVoiceTurn {
  id: string;
  role: ChatVoiceRole;
  text: string;
}

/** A spoken turn that became a message, for the host to store with the conversation. */
export interface ChatSpokenTurn {
  id: string;
  /** The session it was said in. */
  session: number;
  role: ChatVoiceRole;
  text: string;
  isInterrupted: boolean;
  createdAt: string;
}

/** Everything the voice controls show of the session. */
export interface ChatVoiceStatus {
  state: ChatVoiceState;
  microphone: ChatVoiceMicrophone;
  isSpeakerMuted: boolean;
  isUserSpeaking: boolean;
  isAssistantSpeaking: boolean;
  /** From 0 to 1. */
  inputLevel: number;
  outputLevel: number;
  isCameraShared: boolean;
  isScreenShared: boolean;
  progress: readonly ChatVoiceProgress[];
  metrics: ChatVoiceMetrics;
  error: string | undefined;
}

/** What the reader asked for in a voice control. */
export type ChatVoiceRequest =
  | { type: 'start' }
  | { type: 'end' }
  /** Reconnect now, or start again after a disconnection or a failure. */
  | { type: 'retry' }
  | { type: 'dismiss-error' }
  | { type: 'mute-microphone'; isMuted: boolean }
  | { type: 'mute-speaker'; isMuted: boolean }
  | { type: 'interrupt' }
  | { type: 'select-input'; id: string }
  | { type: 'select-output'; id: string }
  | { type: 'select-provider'; id: string }
  | { type: 'select-model'; id: string }
  | { type: 'select-voice'; id: string }
  | { type: 'open-settings' }
  | { type: 'camera'; isShared: boolean }
  | { type: 'screen-share'; isShared: boolean };

/** What the voice controls show, and where they report what the reader asks for. */
export interface ChatVoiceView {
  setup: ChatVoiceSetup;
  status: ChatVoiceStatus;
  /** The turns being spoken, in the order they began. */
  turns: readonly ChatVoiceTurn[];
  onRequest: (request: ChatVoiceRequest) => void;
}

/** A session before any: off, nothing captured, heard or used. */
export const idleVoiceStatus: ChatVoiceStatus = {
  state: 'off',
  microphone: 'off',
  isSpeakerMuted: false,
  isUserSpeaking: false,
  isAssistantSpeaking: false,
  inputLevel: 0,
  outputLevel: 0,
  isCameraShared: false,
  isScreenShared: false,
  progress: [],
  metrics: {},
  error: undefined,
};

/** Whether a session exists, from connecting until it has closed. */
export function isVoiceActive(state: ChatVoiceState): boolean {
  return (
    state === 'connecting' ||
    state === 'live' ||
    state === 'standby' ||
    state === 'reconnecting' ||
    state === 'ending'
  );
}

/** Whether the session can be talked to. */
export function isVoiceTalking(state: ChatVoiceState): boolean {
  return state === 'live' || state === 'standby';
}

export function isSupported(support: ChatVoiceSupport | undefined): boolean {
  return support === 'available';
}

/** Why a shown capability is disabled; none when it is available or hidden. */
export function disabledReason(support: ChatVoiceSupport | undefined): string | undefined {
  return typeof support === 'object' ? support.disabledReason : undefined;
}

/** The option `selected` names, and none when it names none of them. */
export function currentChoice(choices: ChatVoiceChoices | undefined): ChatVoiceOption | undefined {
  const selected = choices?.selected;
  return selected === undefined ? undefined : choices?.options.find(({ id }) => id === selected);
}

/**
 * The choices with `id` chosen, or none when it is not an enabled option or is chosen already, so
 * choosing the current option reports nothing.
 */
export function chooseOption(
  choices: ChatVoiceChoices | undefined,
  id: string,
): ChatVoiceChoices | undefined {
  if (!choices || choices.selected === id) return undefined;
  const offered = choices.options.some(
    (option) => option.id === id && option.disabledReason === undefined,
  );
  return offered ? { ...choices, selected: id } : undefined;
}
