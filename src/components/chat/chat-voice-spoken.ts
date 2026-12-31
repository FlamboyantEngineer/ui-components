// Spoken requests in the one conversation: a spoken message, or typed text a voice session took,
// runs the host's send function without being added again (UIC-CHAT-12.16).

import {
  type ChatEngineContext,
  type ChatSendOptions,
  findCurrentReply,
  findMessage,
  patchState,
  replaceMessage,
} from './chat-controller-state.js';
import type { ChatMessageData } from './chat-parts.js';
import { isAwaitingReader } from './chat-reply.js';
import { flushRun, startRun } from './chat-run.js';
import { flushVoice, isThroughVoice } from './chat-voice-engine.js';

/** How `sendSpoken` takes a message. */
export interface ChatSpokenSendOptions extends ChatSendOptions {
  /**
   * Prepares the message just before it goes into a running reply whose host takes steers, as
   * `sendNow`'s does; it throws to refuse, and the message then waits until the reply ends.
   */
  prepare?: ((message: ChatMessageData) => void) | undefined;
}

function awaitsReader(message: ChatMessageData | undefined) {
  return message?.parts.some(isAwaitingReader) === true;
}

/** Whether a reply that does not run waits for the reader's decision or answers. */
export function waitsForReader(engine: ChatEngineContext): boolean {
  if (engine.run) return false;
  if (awaitsReader(findCurrentReply(engine))) return true;
  return [...engine.continuations.keys()].some((id) => awaitsReader(findMessage(engine, id)));
}

/** A new, empty reply by the assistant, streaming. */
function createReply(engine: ChatEngineContext): ChatMessageData {
  const config = engine.getConfig();
  return {
    id: engine.createId(),
    authorId: config.assistantId,
    createdAt: config.getNow().toISOString(),
    parts: [],
    status: 'streaming',
  };
}

/**
 * Whether the message is the reader's, came through voice and has no reply of its own yet: one
 * restored with its reply right after it ran before.
 */
function canRunSpoken(engine: ChatEngineContext, id: string, options: ChatSendOptions): boolean {
  if (engine.voice.ran.has(id)) return false;
  const { messages } = engine.store.get();
  const index = messages.findLastIndex((message) => message.id === id);
  const message = messages[index];
  if (!message) return false;
  const config = engine.getConfig();
  const next = messages[index + 1];
  const isAnswered = next !== undefined && !next.isSpoken && next.authorId === config.assistantId;
  const hasPrompt = message.parts.some((part) => part.type === 'text' && part.text.trim() !== '');
  return (
    isThroughVoice(engine, message) &&
    !isAnswered &&
    message.isDeleted !== true &&
    message.authorId === config.currentUserId &&
    (options.allowsEmpty === true || hasPrompt)
  );
}

/** Runs the first message that waits and is still there. Says whether one runs now. */
export function startSpoken(engine: ChatEngineContext): boolean {
  const { voice } = engine;
  while (voice.waiting.length > 0) {
    const [id, ...rest] = voice.waiting;
    voice.waiting = rest;
    const { messages } = engine.store.get();
    const index = messages.findLastIndex((message) => message.id === id);
    const message = messages[index];
    if (!message || message.isDeleted) continue;
    const reply = createReply(engine);
    engine.lastRun = { replyId: reply.id };
    startRun(engine, {
      replyId: reply.id,
      messages: messages.slice(0, index + 1),
      transcript: messages.toSpliced(index + 1, 0, reply),
    });
    return true;
  }
  return false;
}

/** Steers the running reply with a message already in the conversation, without adding it. */
function steerSpoken(engine: ChatEngineContext, id: string) {
  const { run } = engine;
  const handler = run?.steer;
  if (!run || !handler) return;
  flushRun(engine, run);
  const earlier = run.replyId;
  let messages = replaceMessage(engine.store.get().messages, earlier, (message) => {
    const { statusText: _statusText, ...rest } = message;
    return { ...rest, status: 'complete' };
  });
  messages = replaceMessage(messages, id, (message) => ({ ...message, isSteer: true }));
  const at = messages.findLastIndex((message) => message.id === id);
  const running = messages.findLastIndex((message) => message.id === earlier);
  const reply = createReply(engine);
  run.earlier.push(earlier);
  run.replyId = reply.id;
  patchState(engine, {
    messages: messages.toSpliced(Math.max(at, running) + 1, 0, reply),
    replyId: reply.id,
  });
  const sent = findMessage(engine, id);
  if (sent) handler(sent);
}

/**
 * Runs the send function for a message of the reader's already in the conversation: a spoken turn,
 * or typed text a voice session took. The message is not added again, and each runs once. While a
 * reply runs, it steers it when the host takes steers; otherwise it waits its turn ahead of the
 * queue, as it does while a reply waits for the reader. It dismisses no approval and no question.
 * Says whether the message runs or waits.
 */
export function sendSpoken(
  engine: ChatEngineContext,
  id: string,
  { prepare, ...options }: ChatSpokenSendOptions,
): boolean {
  flushVoice(engine);
  if (engine.run) flushRun(engine, engine.run);
  if (!canRunSpoken(engine, id, options)) return false;
  const { voice } = engine;
  voice.ran.add(id);
  if (engine.run?.steer) {
    const message = findMessage(engine, id);
    if (message && prepare) {
      try {
        prepare(message);
      } catch (error) {
        voice.waiting = [...voice.waiting, id];
        throw error;
      }
    }
    steerSpoken(engine, id);
    return true;
  }
  voice.waiting = [...voice.waiting, id];
  if (!engine.run && !waitsForReader(engine)) startSpoken(engine);
  return true;
}

/** Lets a message that waits not run after all. It stays in the conversation. */
export function cancelSpoken(engine: ChatEngineContext, id: string): boolean {
  const { voice } = engine;
  const before = voice.waiting.length;
  voice.waiting = voice.waiting.filter((waiting) => waiting !== id);
  return voice.waiting.length < before;
}
