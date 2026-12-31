import { english } from '../locales/en/chat-voice.js';
import { defineStrings } from '../message-format.js';

/** Where a voice session stands, as the bar says it. */
type ChatVoiceStateWord =
  'off' | 'connecting' | 'live' | 'standby' | 'reconnecting' | 'ending' | 'disconnected' | 'failed';

/** Strings of a chat's voice controls (UIC-CHAT-VOICE). */
export interface ChatVoiceStrings {
  /** Marks a message that was said in a voice session, in its footer. */
  chatSpoken: string;
  /** What a voice session that failed says when the host gives no reason. */
  chatVoiceFailed: string;
  /** Starts a voice session. */
  chatVoiceStart: string;
  /** Why the start button rests during a session. */
  chatVoiceIsOn: string;
  /** Ends the voice session. */
  chatVoiceEnd: string;
  /** The menu of providers, voices, devices and sharing. */
  chatVoiceOptions: string;
  /** Starts a new session after one that ended by itself. */
  chatVoiceTryAgain: string;
  /** Tries a lost connection again without waiting. */
  chatVoiceReconnect: string;
  /** Puts the voice error away. */
  chatVoiceDismiss: string;
  /** Mutes the microphone, or opens it again. */
  chatVoiceMuteMicrophone: (isMuted: boolean) => string;
  /** Mutes what the assistant says, or lets it be heard again. */
  chatVoiceMuteSpeaker: (isMuted: boolean) => string;
  /** Cuts the assistant's speech short, and nothing else. */
  chatVoiceInterrupt: string;
  /** What the interrupt button does not do. */
  chatVoiceInterruptNote: string;
  /** Why the interrupt button rests. */
  chatVoiceNotSpeaking: string;
  /** Why a control rests while the session is not connected. */
  chatVoiceNotConnected: string;
  /** The meter of the reader's voice. */
  chatVoiceInputMeter: string;
  /** The meter of the assistant's voice. */
  chatVoiceOutputMeter: string;
  /** What a turn of the reader's says while it is spoken. */
  chatVoiceHearing: string;
  /** What a turn of the assistant's says while it is spoken. */
  chatVoiceSpeaking: string;
  /** Where the session stands. */
  chatVoiceState: (state: ChatVoiceStateWord) => string;
  /** Who speaks while the session is live. */
  chatVoiceSpeakers: (isUserSpeaking: boolean, isAssistantSpeaking: boolean) => string;
  /** What the microphone does, when it does not hear. */
  chatVoiceMicrophoneNote: (
    microphone: 'off' | 'requesting' | 'muted' | 'denied' | 'missing',
  ) => string;
  /** The state with what the microphone does. */
  chatVoiceHeadline: (state: string, note: string) => string;
  /** The speaker is muted, as announced. */
  chatVoiceSpeakerMuted: string;
  /** The camera is shared. */
  chatVoiceCameraShared: string;
  /** The screen is shared. */
  chatVoiceScreenShared: string;
  /** The voice menu's list of providers. */
  chatVoiceProvider: string;
  /** The provider's models. */
  chatVoiceModel: string;
  /** The voices. */
  chatVoiceVoice: string;
  /** The microphones. */
  chatVoiceMicrophone: string;
  /** The speakers. */
  chatVoiceSpeaker: string;
  /** Shares the camera. */
  chatVoiceCamera: string;
  /** Shares the screen. */
  chatVoiceScreen: string;
  /** Opens the host's voice settings. */
  chatVoiceSettings: string;
  /** Heads what the session used. */
  chatVoiceUsage: string;
  /** What another provider, model or voice does to a session. */
  chatVoiceRestarts: string;
  /** How much more work goes on than the line names. */
  chatVoiceMoreTasks: (count: number) => string;
  /** An estimated cost: always said to be one. */
  chatVoiceCost: (amount: string, currency: string) => string;
  /** Time the session spent live or on standby. */
  chatVoiceTime: (time: string, kind: 'active' | 'standby') => string;
  /** Tokens of one kind, in and out, as far as they are known. */
  chatVoiceTokens: (
    kind: 'audio' | 'text',
    input: number | undefined,
    output: number | undefined,
  ) => string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const chatVoiceStrings = defineStrings<ChatVoiceStrings>(english, {
  chatVoiceMuteMicrophone: (isMuted) => ({ isMuted: String(isMuted) }),
  chatVoiceMuteSpeaker: (isMuted) => ({ isMuted: String(isMuted) }),
  chatVoiceState: (state) => ({ state }),
  chatVoiceSpeakers: (isUserSpeaking, isAssistantSpeaking) => ({
    who: isUserSpeaking ? (isAssistantSpeaking ? 'both' : 'user') : 'assistant',
  }),
  chatVoiceMicrophoneNote: (microphone) => ({ microphone }),
  chatVoiceHeadline: (state, note) => ({ state, note }),
  chatVoiceMoreTasks: (count) => ({ count }),
  chatVoiceCost: (amount, currency) => ({ amount, currency }),
  chatVoiceTime: (time, kind) => ({ time, kind }),
  chatVoiceTokens: (kind, input, output) => ({
    kind,
    input: input ?? 0,
    output: output ?? 0,
    sides: input === undefined ? 'out' : output === undefined ? 'in' : 'both',
  }),
});
