// The controller without React: the conversation's store and what the reader and the host do to it.

import { createValueStore } from '../../utils/value-store.js';
import { roomCommands } from './chat-context-room.js';
import {
  type ChatControllerState,
  type ChatEngineConfig,
  type ChatEngineContext,
  type ChatQueuedMessage,
  type ChatQueueOperation,
  type ChatSendOptions,
  type ChatSteerOptions,
  createIdFactory,
  findMessage,
  holdsReply,
  patchState,
  updateMessage,
} from './chat-controller-state.js';
import type { ChatMessageData, ChatOutgoingMessage } from './chat-parts.js';
import { type ChatReactionChange, setChatReaction } from './chat-reactions.js';
import { isAwaitingReader, toDismissal } from './chat-reply.js';
import { findChangedApproval, forgetRemovedRequests, rememberRequests } from './chat-requests.js';
import { createResponses } from './chat-responses.js';
import { abandonRun, checkAwaitedTargets, endRun, flushRun, respond } from './chat-run.js';
import { cancelUnfinishedCalls, endChatReply } from './chat-stream-parts.js';
import {
  continueReply,
  insertSteer,
  restartReply,
  sendNextQueued,
  settle,
  startTurn,
} from './chat-turns.js';
import {
  abortUploads,
  attachFiles,
  hasUploadedFiles,
  interruptUploads,
  releaseUnheldPreviews,
  removeAttachment,
  restorePreviews,
  retryAttachment,
  suspendPreviews,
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
function dismissReply(engine: ChatEngineContext, reply: ChatMessageData | undefined) {
  if (!reply) return;
  engine.continuations.delete(reply.id);
  for (const part of reply.parts.filter(isAwaitingReader)) {
    if (part.id !== undefined)
      respond(engine, {
        target: { messageId: reply.id, partId: part.id },
        response: toDismissal(part),
        continues: false,
      });
  }
  if (!holdsReply(engine.run, reply.id)) {
    engine.callStarts.delete(reply.id);
    updateMessage(engine, reply.id, cancelUnfinishedCalls);
  }
}

/** A ready continuation can have run while an earlier question still holds the queue. */
function dismissWaiting(engine: ChatEngineContext) {
  // What the running reply asked before a steer holds it as much as what it asks now.
  for (const id of engine.run?.earlier ?? []) dismissReply(engine, findMessage(engine, id));
  dismissReply(engine, currentReply(engine));
  for (const id of engine.continuations.keys()) {
    const reply = findMessage(engine, id);
    if (reply?.parts.some(isAwaitingReader)) dismissReply(engine, reply);
  }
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

/** Puts a steer the running reply cannot take first in the queue, marked as waiting to steer. */
function waitToSteer(engine: ChatEngineContext, outgoing: ChatQueuedMessage) {
  patchState(engine, { queue: [{ ...outgoing, isSteer: true }, ...engine.store.get().queue] });
}

/**
 * Sends the reader's message at once without stopping anything (UIC-CHAT-12.9): into the running
 * reply when its host takes steers, else first in the queue, which goes out as soon as the reply
 * ends; with no reply running, it goes out now.
 */
function steerWith(engine: ChatEngineContext, outgoing: ChatQueuedMessage) {
  const { run } = engine;
  if (run?.steer) {
    insertSteer(engine, run, outgoing);
    return;
  }
  if (run) {
    waitToSteer(engine, outgoing);
    return;
  }
  const { conversation } = engine.store.get();
  dismissWaiting(engine);
  if (engine.store.get().conversation === conversation && !engine.run) startTurn(engine, outgoing);
}

/**
 * Sends the reader's message at once, ahead of the queue, as a steer: the running reply goes on
 * (UIC-CHAT-12.9), once `prepare` accepted it when the reply takes it now (UIC-CHAT-12.10).
 */
function sendNow(
  engine: ChatEngineContext,
  message: ChatOutgoingMessage,
  { prepare, ...options }: ChatSendOptions & ChatSteerOptions,
) {
  const outgoing = takeOutgoing(engine, message, options);
  if (!outgoing) return;
  if (prepare && engine.run?.steer) {
    try {
      prepare(outgoing);
    } catch (error) {
      // The files left the composer with it: keep it where a steer the reply cannot take waits.
      waitToSteer(engine, outgoing);
      throw error;
    }
  }
  steerWith(engine, outgoing);
}

/**
 * Takes the queued message `id` out of the queue and steers with it as `sendNow` does; the
 * message the reader edits does not steer, and one `prepare` refuses stays where it is.
 */
function steer(engine: ChatEngineContext, id: string, { prepare }: ChatSteerOptions) {
  const { queue } = engine.store.get();
  const outgoing = queue.find((entry) => entry.id === id);
  if (!outgoing || id === engine.editingQueuedId) return;
  if (engine.run?.steer) prepare?.(outgoing);
  patchState(engine, { queue: queue.filter((entry) => entry !== outgoing) });
  steerWith(engine, outgoing);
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
  releaseUnheldPreviews(engine);
  if (engine.isHeldForEdit && !engine.run) sendNextQueued(engine);
}

function canRetry(engine: ChatEngineContext, message: ChatMessageData) {
  if (engine.run || message.status !== 'error' || message.isDeleted) return false;
  const { replyId, messages } = engine.store.get();
  return message.id === (replyId ?? messages.at(-1)?.id);
}

function retry(engine: ChatEngineContext, messageId?: string) {
  const reply = currentReply(engine);
  if (!reply || !canRetry(engine, reply)) return;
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
  engine.isResetting = true;
  try {
    if (engine.run) abandonRun(engine, engine.run);
    abortUploads(engine);
  } finally {
    engine.isResetting = false;
  }
  engine.requests.clear();
  rememberRequests(engine.requests, messages);
  engine.lastRun = undefined;
  engine.continuations.clear();
  engine.callStarts.clear();
  engine.editingQueuedId = undefined;
  engine.isHeldForEdit = false;
  patchState(engine, {
    messages,
    conversation: engine.createId(),
    alwaysAllowed: [],
    isPending: false,
    replyId: undefined,
    queue: [],
    attachments: [],
    contextUsage: undefined,
  });
}

function updateConversation(engine: ChatEngineContext, update: ChatMessagesUpdate) {
  if (engine.run) flushRun(engine, engine.run);
  const { messages, conversation } = engine.store.get();
  const next = update(messages);
  if (next === messages || engine.store.get().conversation !== conversation) return;
  const changed = findChangedApproval(engine.requests, next);
  if (changed !== undefined) {
    const outcome = { status: 'error', error: engine.getConfig().failureText } as const;
    if (engine.run && holdsReply(engine.run, changed)) endRun(engine, engine.run, outcome);
    else {
      engine.continuations.delete(changed);
      engine.callStarts.delete(changed);
      updateMessage(engine, changed, (message) => endChatReply(message, outcome, {}));
    }
    return;
  }
  rememberRequests(engine.requests, next);
  forgetRemovedRequests(engine.requests, next, engine.run?.replyId);
  patchState(engine, { messages: next });
  checkAwaitedTargets(engine);
}

/** Creates the controller over `initialMessages`, reading the host's options through `getConfig`. */
export function createChatEngine(
  getConfig: () => ChatEngineConfig,
  initialMessages: readonly ChatMessageData[],
) {
  const createId = createIdFactory();
  const engine: ChatEngineContext = {
    store: createValueStore<ChatControllerState>({
      messages: initialMessages,
      conversation: createId(),
      isPending: false,
      replyId: undefined,
      queue: [],
      attachments: [],
      alwaysAllowed: [],
      contextUsage: undefined,
    }),
    getConfig,
    createId,
    isResetting: false,
    requests: new Map(),
    continuations: new Map(),
    callStarts: new Map(),
    uploads: new Map(),
    previews: new Map(),
    run: undefined,
    editingQueuedId: undefined,
    isHeldForEdit: false,
    lastRun: undefined,
    onSettle: (settled) => settle(engine, settled),
  };
  rememberRequests(engine.requests, initialMessages);
  // A reset owns its abort listeners. They cannot enqueue work in either conversation.
  function command<Args extends unknown[]>(run: (...args: Args) => void) {
    return (...args: Args) => {
      if (!engine.isResetting) run(...args);
    };
  }
  return {
    store: engine.store,
    send: command((message: ChatOutgoingMessage, options: ChatSendOptions = {}) =>
      send(engine, message, options),
    ),
    sendNow: command(
      (message: ChatOutgoingMessage, options: ChatSendOptions & ChatSteerOptions = {}) =>
        sendNow(engine, message, options),
    ),
    steer: command((id: string, options: ChatSteerOptions = {}) => steer(engine, id, options)),
    stop: command(() => {
      if (engine.run) endRun(engine, engine.run, { status: 'cancelled' });
    }),
    canRetry: (message: ChatMessageData) => canRetry(engine, message),
    retry: command((messageId?: string) => retry(engine, messageId)),
    updateMessages: command((update: ChatMessagesUpdate) => updateConversation(engine, update)),
    setReaction: command(({ participantId, ...change }: ChatControllerReaction) => {
      const reactor = participantId ?? engine.getConfig().assistantId;
      if (engine.run) flushRun(engine, engine.run);
      const { messages } = engine.store.get();
      const next = setChatReaction(messages, { ...change, participantId: reactor });
      if (next !== messages) patchState(engine, { messages: next });
    }),
    resetConversation: command((messages: readonly ChatMessageData[] = []) =>
      resetConversation(engine, messages),
    ),
    setQueue: command((queue: readonly ChatQueuedMessage[], operation?: ChatQueueOperation) =>
      setQueue(engine, queue, operation),
    ),
    setEditingQueued: command((id: string | undefined) => setEditingQueued(engine, id)),
    ...roomCommands(engine),
    responses: (conversation: string) => createResponses(engine, conversation),
    attach: command((files: File[]) => attachFiles(engine, files)),
    removeAttachment: command((id: string) => removeAttachment(engine, id)),
    retryAttachment: command((id: string) => retryAttachment(engine, id)),
    /** Shows the pictures `dispose` released again, as when the hook's component is revealed. */
    connect: command(() => restorePreviews(engine)),
    /**
     * Stops the running reply and the uploads and releases the pictures of files not sent yet, as
     * when the hook's component unmounts or is hidden.
     */
    dispose: command(() => {
      if (engine.run) endRun(engine, engine.run, { status: 'cancelled' });
      interruptUploads(engine);
      suspendPreviews(engine);
    }),
  };
}

/** The controller `createChatEngine` returns. */
export type ChatEngine = ReturnType<typeof createChatEngine>;
