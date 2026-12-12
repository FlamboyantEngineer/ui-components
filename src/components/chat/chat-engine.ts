// The controller without React: the conversation's store and what the reader and the host do to it.

import { createValueStore } from '../../utils/value-store.js';
import {
  type ChatControllerState,
  type ChatEngineConfig,
  type ChatEngineContext,
  type ChatQueuedMessage,
  type ChatQueueOperation,
  type ChatSendOptions,
  type ChatSettled,
  createIdFactory,
  patchState,
  readAlwaysAllowed,
  updateMessage,
} from './chat-controller-state.js';
import type { ChatMessageData, ChatOutgoingMessage } from './chat-parts.js';
import type { ChatQuestionAnswer } from './chat-question.js';
import { type ChatReactionChange, setChatReaction } from './chat-reactions.js';
import {
  type ChatReaderResponse,
  createOutgoingMessage,
  isAwaitingReader,
  toDismissal,
} from './chat-reply.js';
import { abandonRun, endRun, flushRun, respond, startRun } from './chat-run.js';
import { cancelUnfinishedCalls } from './chat-stream-parts.js';
import {
  abortUploads,
  attachFiles,
  hasUploadedFiles,
  removeAttachment,
  retryAttachment,
  takeUploadedFiles,
} from './chat-uploads.js';

/** An edit of the conversation as it stands, such as a reaction or an older page. */
export type ChatMessagesUpdate = (
  messages: readonly ChatMessageData[],
) => readonly ChatMessageData[];

/** A reaction the controller sets: by the assistant unless it names another participant. */
export type ChatControllerReaction = Omit<ChatReactionChange, 'participantId'> & {
  participantId?: string | undefined;
};

/** The message `id` of the conversation as it stands. */
function findMessage(engine: ChatEngineContext, id: string | undefined) {
  return id === undefined ? undefined : engine.store.get().messages.find((m) => m.id === id);
}

/**
 * The reply the controller answers for: the one it streams or last streamed into, wherever the
 * host's updates put it, or, before it streamed any, the conversation's last message.
 */
function currentReply(engine: ChatEngineContext): ChatMessageData | undefined {
  const { replyId, messages } = engine.store.get();
  return replyId === undefined ? messages.at(-1) : findMessage(engine, replyId);
}

/**
 * Dismisses what the current reply waits for: denies its approvals and dismisses its questions,
 * without continuing it. A reply that is not running then never continues, so the calls it left
 * running are cancelled; a running one cancels them when it ends.
 */
function dismissWaiting(engine: ChatEngineContext) {
  if (engine.run) engine.run.needsContinuation = false;
  const reply = currentReply(engine);
  if (!reply) return;
  for (const part of reply.parts.filter(isAwaitingReader)) {
    if (part.id) respond(engine, { id: part.id, response: toDismissal(part), continues: false });
  }
  if (!engine.run) updateMessage(engine, reply.id, cancelUnfinishedCalls);
}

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

/** Streams the reply to `conversation` into a new, empty reply after it. */
function startReply(engine: ChatEngineContext, conversation: readonly ChatMessageData[]) {
  const reply = createReply(engine);
  patchState(engine, { messages: [...conversation, reply], replyId: reply.id });
  engine.lastRun = { replyId: reply.id };
  startRun(engine, { replyId: reply.id, messages: conversation });
}

/** Sends the reader's message and streams the reply to it. */
function startTurn(engine: ChatEngineContext, outgoing: ChatQueuedMessage) {
  dismissWaiting(engine);
  const author = {
    authorId: engine.getConfig().currentUserId,
    createdAt: engine.getConfig().getNow().toISOString(),
  };
  const sent = createOutgoingMessage(outgoing, author);
  startReply(engine, [...engine.store.get().messages, sent]);
}

/**
 * Streams on into `reply` where it stands, from the conversation up to and including it; messages
 * the host added after it stay after it.
 */
function continueReply(engine: ChatEngineContext, reply: ChatMessageData) {
  const { status: _status, error: _error, ...rest } = reply;
  const { messages } = engine.store.get();
  const index = messages.findIndex((message) => message.id === reply.id);
  if (index < 0) return;
  const streaming: ChatMessageData = { ...rest, status: 'streaming' };
  patchState(engine, {
    messages: messages.map((message, at) => (at === index ? streaming : message)),
    replyId: reply.id,
  });
  engine.lastRun = { replyId: reply.id, baseParts: reply.parts };
  const conversation = [...messages.slice(0, index), { ...rest, status: 'complete' as const }];
  startRun(engine, { replyId: reply.id, messages: conversation });
}

/** Streams a new reply in place of the failed `reply`, to the conversation before it. */
function restartReply(engine: ChatEngineContext, failed: ChatMessageData) {
  const { messages } = engine.store.get();
  const index = messages.findIndex((message) => message.id === failed.id);
  if (index < 0) return;
  const reply = createReply(engine);
  patchState(engine, {
    messages: messages.map((message, at) => (at === index ? reply : message)),
    replyId: reply.id,
  });
  engine.lastRun = { replyId: reply.id };
  startRun(engine, { replyId: reply.id, messages: messages.slice(0, index) });
}

/** Sends the first queued message, or waits while the reader edits it. */
function sendNextQueued(engine: ChatEngineContext) {
  const { queue } = engine.store.get();
  const next = queue[0];
  engine.isHeldForEdit = next !== undefined && next.id === engine.editingQueuedId;
  if (!next || engine.isHeldForEdit) return;
  patchState(engine, { queue: queue.slice(1) });
  startTurn(engine, next);
}

/**
 * After a reply stopped streaming. A reply that still waits for the reader holds the queue: the
 * reader's answer continues it, and the queue goes on once that continuation finishes. A reply
 * that ended by itself continues when the reader gave responses it has not streamed on from;
 * otherwise nothing continues it, so its unfinished calls are cancelled and the next queued message
 * goes out. A stopped or failed reply holds the queue.
 */
function settle(engine: ChatEngineContext, settled: ChatSettled) {
  if (!settled.isComplete || engine.run) return;
  const reply = findMessage(engine, settled.replyId);
  if (reply?.parts.some(isAwaitingReader)) return;
  if (reply && settled.needsContinuation) {
    continueReply(engine, reply);
    return;
  }
  if (reply) updateMessage(engine, reply.id, cancelUnfinishedCalls);
  sendNextQueued(engine);
}

/**
 * The reader's message with the uploaded files, which leave the composer; nothing when it is blank,
 * unless `allowsEmpty` says a blank message carries the request.
 */
function takeOutgoing(
  engine: ChatEngineContext,
  { text, tokens, replyTo }: ChatOutgoingMessage,
  { allowsEmpty = false }: ChatSendOptions,
): ChatQueuedMessage | undefined {
  if (!allowsEmpty && !text.trim() && !hasUploadedFiles(engine)) return undefined;
  const attachments = takeUploadedFiles(engine);
  const message: ChatQueuedMessage = { id: engine.createId(), text };
  if (tokens?.length) message.tokens = tokens;
  if (replyTo !== undefined) message.replyTo = replyTo;
  if (attachments.length) message.attachments = attachments;
  return message;
}

function send(engine: ChatEngineContext, message: ChatOutgoingMessage, options: ChatSendOptions) {
  const outgoing = takeOutgoing(engine, message, options);
  if (!outgoing) return;
  dismissWaiting(engine);
  const { queue } = engine.store.get();
  if (!engine.run && queue.length === 0) {
    startTurn(engine, outgoing);
    return;
  }
  patchState(engine, { queue: [...queue, outgoing] });
  if (!engine.run) sendNextQueued(engine);
}

/**
 * Stops the running reply, keeping what it streamed, and sends the reader's message at once, ahead
 * of the queue, which goes on once the new reply finishes.
 */
function sendNow(
  engine: ChatEngineContext,
  message: ChatOutgoingMessage,
  options: ChatSendOptions,
) {
  const outgoing = takeOutgoing(engine, message, options);
  if (!outgoing) return;
  if (engine.run) endRun(engine, engine.run, { status: 'cancelled' });
  startTurn(engine, outgoing);
}

/**
 * Takes the queued message `id` out of the queue and sends it at once as `sendNow` does: the running
 * reply stops, keeping what it streamed, and the rest of the queue goes on once the new reply
 * finishes.
 */
function steer(engine: ChatEngineContext, id: string) {
  const { queue } = engine.store.get();
  const outgoing = queue.find((entry) => entry.id === id);
  if (!outgoing || id === engine.editingQueuedId) return;
  patchState(engine, { queue: queue.filter((entry) => entry !== outgoing) });
  if (engine.run) endRun(engine, engine.run, { status: 'cancelled' });
  startTurn(engine, outgoing);
}

/**
 * Records the queued message the reader edits, or the edit's end, when the queue goes on from
 * where it waited for the edit, with the message's saved text.
 */
function setEditingQueued(engine: ChatEngineContext, id: string | undefined) {
  engine.editingQueuedId = id;
  if (engine.isHeldForEdit && !engine.run) sendNextQueued(engine);
}

/** A reorder or removal can uncover a new head while a previous head was being edited. */
function setQueue(
  engine: ChatEngineContext,
  queue: readonly ChatQueuedMessage[],
  operation?: ChatQueueOperation,
) {
  if (operation?.type === 'edit') {
    takeUploadedFiles(engine, new Set(operation.attachments.map((file) => file.id)));
  }
  patchState(engine, { queue });
  if (engine.isHeldForEdit && !engine.run) sendNextQueued(engine);
}

/**
 * Runs the turn of the current reply again after it failed, when `messageId` is omitted or names
 * that reply: as the reply stood before, or from scratch.
 */
function retry(engine: ChatEngineContext, messageId?: string) {
  const reply = currentReply(engine);
  if (engine.run || reply?.status !== 'error') return;
  if (messageId !== undefined && messageId !== reply.id) return;
  const baseParts = engine.lastRun?.replyId === reply.id ? engine.lastRun.baseParts : undefined;
  if (baseParts) continueReply(engine, { ...reply, parts: baseParts });
  else restartReply(engine, reply);
}

/**
 * Replaces the conversation and drops everything the old one owned, at once: the running reply is
 * abandoned (its signal aborts, its waiters reject, its late events are ignored and it sends nothing
 * queued), and the queue, the composer's files and their uploads and the retry record are cleared.
 */
function resetConversation(engine: ChatEngineContext, messages: readonly ChatMessageData[]) {
  if (engine.run) abandonRun(engine, engine.run);
  abortUploads(engine);
  engine.lastRun = undefined;
  engine.editingQueuedId = undefined;
  engine.isHeldForEdit = false;
  patchState(engine, {
    messages,
    isPending: false,
    replyId: undefined,
    queue: [],
    attachments: [],
  });
}

/** Records Always allow for the call's tool and lets the call run. */
function alwaysAllow(engine: ChatEngineContext, callId: string) {
  const call = engine.store
    .get()
    .messages.flatMap((message) => message.parts)
    .findLast((part) => part.type === 'tool-call' && part.id === callId && isAwaitingReader(part));
  if (call?.type !== 'tool-call') return;
  const allowed = readAlwaysAllowed(engine);
  if (!allowed.includes(call.name)) {
    const next = [...allowed, call.name];
    if (engine.getConfig().alwaysAllowed === undefined) patchState(engine, { alwaysAllowed: next });
    engine.getConfig().onAlwaysAllowedChange?.(next);
  }
  respond(engine, {
    id: callId,
    response: { type: 'approval', decision: 'always' },
    continues: true,
  });
}

/** Creates the controller over `initialMessages`, reading the host's options through `getConfig`. */
export function createChatEngine(
  getConfig: () => ChatEngineConfig,
  initialMessages: readonly ChatMessageData[],
) {
  const engine: ChatEngineContext = {
    store: createValueStore<ChatControllerState>({
      messages: initialMessages,
      isPending: false,
      replyId: undefined,
      queue: [],
      attachments: [],
      alwaysAllowed: [],
    }),
    getConfig,
    createId: createIdFactory(),
    uploads: new Map(),
    run: undefined,
    editingQueuedId: undefined,
    isHeldForEdit: false,
    lastRun: undefined,
    onSettle: (settled) => settle(engine, settled),
  };
  const answer = (id: string, response: ChatReaderResponse) => {
    respond(engine, { id, response, continues: true });
  };
  return {
    store: engine.store,
    send: (message: ChatOutgoingMessage, options: ChatSendOptions = {}) =>
      send(engine, message, options),
    sendNow: (message: ChatOutgoingMessage, options: ChatSendOptions = {}) =>
      sendNow(engine, message, options),
    steer: (id: string) => steer(engine, id),
    stop: () => {
      if (engine.run) endRun(engine, engine.run, { status: 'cancelled' });
    },
    retry: (messageId?: string) => retry(engine, messageId),
    updateMessages: (update: ChatMessagesUpdate) => {
      // The host's update sees, and keeps, what the running reply streamed so far.
      if (engine.run) flushRun(engine, engine.run);
      patchState(engine, { messages: update(engine.store.get().messages) });
    },
    setReaction: ({ participantId, ...change }: ChatControllerReaction) => {
      const reactor = participantId ?? engine.getConfig().assistantId;
      if (engine.run) flushRun(engine, engine.run);
      const { messages } = engine.store.get();
      const next = setChatReaction(messages, { ...change, participantId: reactor });
      if (next !== messages) patchState(engine, { messages: next });
    },
    resetConversation: (messages: readonly ChatMessageData[] = []) =>
      resetConversation(engine, messages),
    setQueue: (queue: readonly ChatQueuedMessage[], operation?: ChatQueueOperation) =>
      setQueue(engine, queue, operation),
    setEditingQueued: (id: string | undefined) => setEditingQueued(engine, id),
    approve: (id: string) => answer(id, { type: 'approval', decision: 'approved' }),
    deny: (id: string, reason?: string) =>
      answer(id, { type: 'approval', decision: 'denied', reason }),
    alwaysAllow: (id: string) => alwaysAllow(engine, id),
    answerQuestion: (id: string, answers: ChatQuestionAnswer[]) =>
      answer(id, { type: 'question', status: 'answered', answers }),
    dismissQuestion: (id: string) =>
      answer(id, { type: 'question', status: 'dismissed', answers: [] }),
    attach: (files: File[]) => attachFiles(engine, files),
    removeAttachment: (id: string) => removeAttachment(engine, id),
    retryAttachment: (id: string) => retryAttachment(engine, id),
    /** Stops the running reply and the uploads, as when the hook's component unmounts. */
    dispose: () => {
      if (engine.run) endRun(engine, engine.run, { status: 'cancelled' });
      abortUploads(engine);
    },
  };
}

/** The controller `createChatEngine` returns. */
export type ChatEngine = ReturnType<typeof createChatEngine>;
