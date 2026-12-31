// What the host of a voice session reported, followed into the session's status, its turns being
// spoken and the messages they become (UIC-CHAT-12.14, 12.15).

import { type ChatEngineContext, findMessage, patchState } from './chat-controller-state.js';
import type { ChatMessageData } from './chat-parts.js';
import { addPartial } from './chat-voice-mailbox.js';
import {
  type ChatSpokenTurn,
  type ChatVoiceEvent,
  type ChatVoiceState,
  type ChatVoiceStatus,
  isVoiceActive,
} from './chat-voice-model.js';
import {
  finish,
  patchStatus,
  patchVoice,
  placeOf,
  readVoice,
  setVoiceSetup,
} from './chat-voice-store.js';

function followState(engine: ChatEngineContext, state: ChatVoiceState) {
  const { status } = readVoice(engine);
  if (!isVoiceActive(state)) finish(engine, state);
  // A session the reader ended does not come back by itself. A new state puts an error away; the
  // same state told again does not.
  else if (status.state !== 'ending' && status.state !== state)
    patchStatus(engine, { state, error: undefined });
}

/** A level as the controls draw it: from 0 to 1, and silent when it is no number. */
function level(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

/** The turn as it is being spoken, begun when it is new; none once it is a message. */
function speak(
  engine: ChatEngineContext,
  event: Extract<ChatVoiceEvent, { type: 'turn-delta' | 'turn-text' }>,
) {
  const { turn, role } = event;
  if (placeOf(engine, turn).isSettled) return;
  const { turns } = readVoice(engine);
  const index = turns.findIndex((known) => known.id === turn);
  const known = turns[index];
  // A delta goes on with what was said; a text says it all again.
  const text = addPartial(event.type === 'turn-delta' ? (known?.text ?? '') : '', event.text);
  patchVoice(engine, {
    turns: known ? turns.with(index, { ...known, text }) : [...turns, { id: turn, role, text }],
  });
}

/** Whether a message is a turn that began after the place `place`. */
function isLater(engine: ChatEngineContext, message: ChatMessageData, place: number) {
  const known = engine.voice.places.get(message.id);
  return known !== undefined && known.place > place;
}

/**
 * Makes a turn a message of the conversation, once: where it began among the turns, whatever else
 * came in between, so a slow transcription does not follow its own answer. Nothing else of the
 * conversation changes, and nothing in it is answered by it.
 */
function settleTurn(
  engine: ChatEngineContext,
  event: Extract<ChatVoiceEvent, { type: 'turn-final' }>,
) {
  const { turn: id, role, text } = event;
  const voice = readVoice(engine);
  patchVoice(engine, { turns: voice.turns.filter((known) => known.id !== id) });
  const known = findMessage(engine, id) !== undefined;
  const place = placeOf(engine, id);
  const wasSettled = place.isSettled;
  place.isSettled = true;
  if (wasSettled || known || !text.trim()) return;
  const config = engine.getConfig();
  const createdAt = config.getNow().toISOString();
  const message: ChatMessageData = {
    id,
    authorId: role === 'user' ? config.currentUserId : config.assistantId,
    createdAt,
    // What was said is no markup.
    parts: [{ type: 'text', text, format: 'plain' }],
    isSpoken: true,
  };
  const { messages } = engine.store.get();
  const at = messages.findIndex((other) => isLater(engine, other, place.place));
  patchState(engine, {
    messages: at < 0 ? [...messages, message] : messages.toSpliced(at, 0, message),
  });
  const spoken: ChatSpokenTurn = {
    id,
    session: voice.session,
    role,
    text,
    isInterrupted: event.isInterrupted === true,
    createdAt,
  };
  config.onSpokenTurn?.(spoken);
}

function followProgress(engine: ChatEngineContext, task: string, text: string | undefined) {
  const { progress } = readVoice(engine).status;
  const index = progress.findIndex((known) => known.task === task);
  const known = progress[index];
  const next =
    text === undefined
      ? progress.filter((entry) => entry.task !== task)
      : known
        ? progress.with(index, { task, text })
        : [...progress, { task, text }];
  patchStatus(engine, { progress: next });
}

/** What an event about the session's status sets in it; none for an event of another kind. */
function toStatusPatch(event: ChatVoiceEvent): Partial<ChatVoiceStatus> | undefined {
  switch (event.type) {
    case 'microphone':
      return { microphone: event.microphone };
    case 'speaker-muted':
      return { isSpeakerMuted: event.isMuted };
    case 'level':
      return { inputLevel: level(event.input), outputLevel: level(event.output) };
    case 'activity':
      return {
        isUserSpeaking: event.isUserSpeaking,
        isAssistantSpeaking: event.isAssistantSpeaking,
      };
    case 'interrupted':
      return { isAssistantSpeaking: false, outputLevel: 0 };
    case 'metrics':
      return { metrics: event.metrics };
    case 'camera':
      return { isCameraShared: event.isShared };
    case 'screen-share':
      return { isScreenShared: event.isShared };
    default:
      return undefined;
  }
}

/** Follows an event about a turn or a task. Says whether it was one. */
function followTurn(engine: ChatEngineContext, event: ChatVoiceEvent): boolean {
  switch (event.type) {
    case 'turn-delta':
    case 'turn-text':
      speak(engine, event);
      return true;
    case 'turn-final':
      settleTurn(engine, event);
      return true;
    case 'turn-dropped': {
      const { turns } = readVoice(engine);
      patchVoice(engine, { turns: turns.filter((known) => known.id !== event.turn) });
      return true;
    }
    case 'progress':
      followProgress(engine, event.task, event.text);
      return true;
    default:
      return false;
  }
}

/** The error to show: the host's words, else the controller's own. */
function toError(engine: ChatEngineContext, message: string): string {
  if (message.trim()) return message;
  const config = engine.getConfig();
  return config.voiceFailureText ?? config.failureText;
}

/** Follows an event about the session as a whole: its state, devices, connection and errors. */
function followSession(engine: ChatEngineContext, event: ChatVoiceEvent) {
  switch (event.type) {
    case 'state':
      followState(engine, event.state);
      return;
    case 'devices': {
      const { setup } = readVoice(engine);
      setVoiceSetup(engine, { ...setup, inputs: event.inputs, outputs: event.outputs }, true);
      return;
    }
    case 'renewed':
      if (readVoice(engine).status.state === 'reconnecting') followState(engine, 'live');
      return;
    case 'error':
      patchStatus(engine, { error: toError(engine, event.message) });
      if (event.isFatal) followState(engine, 'failed');
      return;
    default:
      return;
  }
}

/** Follows one event the host reported. */
export function follow(engine: ChatEngineContext, event: ChatVoiceEvent) {
  const patch = toStatusPatch(event);
  if (patch) patchStatus(engine, patch);
  else if (!followTurn(engine, event)) followSession(engine, event);
}
