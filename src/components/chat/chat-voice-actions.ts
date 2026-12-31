// What a chat engine offers of its voice session, and the way typed text goes into the session
// instead of the text chat (UIC-CHAT-12.14, 12.16).

import type { ChatEngineContext, ChatQueuedMessage } from './chat-controller-state.js';
import { createOutgoingMessage } from './chat-reply.js';
import {
  applyVoice,
  endVoice,
  sendVoiceText,
  startVoice,
  voiceTakes,
} from './chat-voice-engine.js';
import type { ChatVoiceRequest, ChatVoiceSetup } from './chat-voice-model.js';
import {
  cancelSpoken,
  type ChatSpokenSendOptions,
  sendSpoken,
  waitsForReader,
} from './chat-voice-spoken.js';
import { setVoiceSetup } from './chat-voice-store.js';

/** The engine's voice methods; none does anything while the conversation is being replaced. */
export function createVoiceActions(engine: ChatEngineContext) {
  /** A command that says whether it did anything. */
  const ask =
    <Args extends unknown[]>(run: (...args: Args) => boolean) =>
    (...args: Args) =>
      !engine.isResetting && run(...args);
  return {
    startVoice: ask(() => startVoice(engine)),
    endVoice: ask(() => endVoice(engine)),
    applyVoice: ask((request: ChatVoiceRequest) => applyVoice(engine, request)),
    setVoiceSetup: (setup: ChatVoiceSetup) => {
      if (!engine.isResetting) setVoiceSetup(engine, setup);
    },
    sendSpoken: ask((id: string, options: ChatSpokenSendOptions = {}) =>
      sendSpoken(engine, id, options),
    ),
    cancelSpoken: ask((id: string) => cancelSpoken(engine, id)),
    waitingSpoken: (): readonly string[] => engine.voice.waiting,
  };
}

/**
 * Sends a typed message into the voice session when the session takes it (UIC-CHAT-12.16): it joins
 * the conversation, and its text goes to the host. Says whether it went.
 */
export function sendThroughVoice(engine: ChatEngineContext, outgoing: ChatQueuedMessage): boolean {
  if (!voiceTakes(engine, outgoing, waitsForReader(engine))) return false;
  const { currentUserId, getNow } = engine.getConfig();
  const author = { authorId: currentUserId, createdAt: getNow().toISOString() };
  sendVoiceText(engine, createOutgoingMessage(outgoing, author), outgoing.text);
  return true;
}
