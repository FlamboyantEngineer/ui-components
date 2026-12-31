// Each turn publishes the full transcript and sends only the history up to the reply.
import {
  type ChatEngineContext,
  type ChatQueuedMessage,
  type ChatRun,
  type ChatSettled,
  findMessage,
  patchState,
  replaceMessage,
  updateMessage,
} from './chat-controller-state.js';
import type { ChatMessageData } from './chat-parts.js';
import { createOutgoingMessage, isAwaitingReader, takesAnswers } from './chat-reply.js';
import { hasCurrentResponse } from './chat-requests.js';
import { flushRun, startRun } from './chat-run.js';
import { cancelUnfinishedCalls, endChatReply } from './chat-stream-parts.js';
import { handOverPreviews } from './chat-uploads.js';
import { startSpoken } from './chat-voice-spoken.js';

/** A new, empty reply by the assistant, streaming. */
function createReply(engine: ChatEngineContext): ChatMessageData {
  return {
    id: engine.createId(),
    authorId: engine.getConfig().assistantId,
    createdAt: engine.getConfig().getNow().toISOString(),
    parts: [],
    status: 'streaming',
  };
}

/** The reader's message as the conversation shows it, now. */
function createSent(engine: ChatEngineContext, outgoing: ChatQueuedMessage): ChatMessageData {
  const author = {
    authorId: engine.getConfig().currentUserId,
    createdAt: engine.getConfig().getNow().toISOString(),
  };
  handOverPreviews(engine, outgoing.attachments);
  return createOutgoingMessage(outgoing, author);
}

/**
 * Inserts the reader's steer into the running reply without stopping it (UIC-CHAT-12.9): the
 * reply so far stays where it is, complete, with its calls and reasoning going on there; the
 * reader's message follows it, then a new reply the run streams on into, and the host's steer
 * handler receives the message.
 */
export function insertSteer(engine: ChatEngineContext, run: ChatRun, outgoing: ChatQueuedMessage) {
  const handler = run.steer;
  if (!handler) return;
  flushRun(engine, run);
  const sent: ChatMessageData = { ...createSent(engine, outgoing), isSteer: true };
  const reply = createReply(engine);
  const earlier = run.replyId;
  const messages = replaceMessage(engine.store.get().messages, earlier, (message) => {
    const { statusText: _statusText, ...rest } = message;
    return { ...rest, status: 'complete' };
  });
  run.earlier.push(earlier);
  run.replyId = reply.id;
  patchState(engine, { messages: [...messages, sent, reply], replyId: reply.id });
  handler(sent);
}

/** Sends the reader's message and streams the reply to it. */
export function startTurn(engine: ChatEngineContext, outgoing: ChatQueuedMessage) {
  const sent = createSent(engine, outgoing);
  const messages = [...engine.store.get().messages, sent];
  const reply = createReply(engine);
  engine.lastRun = { replyId: reply.id };
  startRun(engine, { replyId: reply.id, messages, transcript: [...messages, reply] });
}

/**
 * Streams on into `reply` where it stands, from the conversation up to and including it; messages
 * the host added after it stay after it.
 */
export function continueReply(engine: ChatEngineContext, reply: ChatMessageData) {
  const { status: _status, error: _error, ...rest } = reply;
  const { messages } = engine.store.get();
  const index = messages.findLastIndex((message) => message.id === reply.id);
  if (index < 0) return;
  const streaming: ChatMessageData = { ...rest, status: 'streaming' };
  engine.lastRun = { replyId: reply.id, baseParts: reply.parts };
  const conversation = [...messages.slice(0, index), { ...rest, status: 'complete' as const }];
  startRun(engine, {
    replyId: reply.id,
    messages: conversation,
    transcript: messages.with(index, streaming),
  });
}

/** Streams a new reply in place of the failed `reply`, to the conversation before it. */
export function restartReply(engine: ChatEngineContext, failed: ChatMessageData) {
  const { messages } = engine.store.get();
  const index = messages.findLastIndex((message) => message.id === failed.id);
  if (index < 0) return;
  const reply = createReply(engine);
  engine.lastRun = { replyId: reply.id };
  startRun(engine, {
    replyId: reply.id,
    messages: messages.slice(0, index),
    transcript: messages.with(index, reply),
  });
}

/**
 * Runs a spoken request that waits, else sends the first queued message, or waits while the reader
 * edits it.
 */
export function sendNextQueued(engine: ChatEngineContext) {
  if (startSpoken(engine)) return;
  const { queue } = engine.store.get();
  const next = queue[0];
  engine.isHeldForEdit = next !== undefined && next.id === engine.editingQueuedId;
  if (!next || engine.isHeldForEdit) return;
  patchState(engine, { queue: queue.slice(1) });
  startTurn(engine, next);
}

function continuationReply(engine: ChatEngineContext, id: string, targets: ReadonlySet<string>) {
  const reply = findMessage(engine, id);
  if (!reply || !takesAnswers(reply)) return undefined;
  if (reply.parts.some(isAwaitingReader) || hasCurrentResponse(reply, targets)) return reply;
  return undefined;
}

function cancelContinuations(engine: ChatEngineContext) {
  for (const [id, targets] of engine.continuations) {
    engine.callStarts.delete(id);
    if (!continuationReply(engine, id, targets)) continue;
    updateMessage(engine, id, (message) => endChatReply(message, { status: 'cancelled' }, {}));
  }
  engine.continuations.clear();
}

/** Re-read the reply at dispatch. An older approval can wait behind a different running reply. */
export function settle(engine: ChatEngineContext, settled: ChatSettled) {
  if (engine.run) return;
  if (!settled.isComplete) {
    engine.continuations.delete(settled.replyId);
    cancelContinuations(engine);
    return;
  }
  const reply = findMessage(engine, settled.replyId);
  if (reply?.parts.some(isAwaitingReader) && !engine.continuations.has(reply.id)) {
    engine.continuations.set(reply.id, new Set());
  }
  if (!engine.continuations.has(settled.replyId)) {
    engine.callStarts.delete(settled.replyId);
    if (reply) updateMessage(engine, reply.id, cancelUnfinishedCalls);
  }
  resumeNext(engine);
}

function resumeNext(engine: ChatEngineContext) {
  for (const [id, targets] of engine.continuations) {
    const next = continuationReply(engine, id, targets);
    if (!next) {
      engine.continuations.delete(id);
      engine.callStarts.delete(id);
      continue;
    }
    if (next.parts.some(isAwaitingReader)) continue;
    engine.continuations.delete(id);
    continueReply(engine, next);
    return;
  }
  if (!engine.continuations.size) sendNextQueued(engine);
}
