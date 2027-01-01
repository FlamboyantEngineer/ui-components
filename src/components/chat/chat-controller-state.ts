// The controller's state, the host's functions it calls, and the mutable context its parts share.

import type { ValueStore } from '../../utils/value-store.js';
import type { AttachmentData } from '../attachment/attachment.js';
import type {
  ChatMessageData,
  ChatOutgoingMessage,
  ChatPart,
  ChatTextToken,
} from './chat-parts.js';
import type { ChatReaderResponse } from './chat-reply.js';
import type { ChatRequests } from './chat-requests.js';
import type { ChatSessionInfo } from './chat-session-info.js';
import type { ChatStreamEvent } from './chat-stream.js';
import type { ChatSpokenTurn, ChatVoiceSetup } from './chat-voice-model.js';
import type { ChatVoiceHandler, ChatVoiceStore, VoiceInternals } from './chat-voice-store.js';

/** How the controller's `send` and `sendNow` take a message. */
export interface ChatSendOptions {
  /**
   * Sends a blank message without files too, as when context the host adds carries the request.
   * The chat's composer sends this way: it lets a blank message through only with `allowsEmptySubmit`.
   */
  allowsEmpty?: boolean | undefined;
}

/** How a steer goes out: `steer` takes these, and `sendNow` takes them with its send options. */
export interface ChatSteerOptions {
  /**
   * Prepares the exact message, with its complete files, just before it goes into a running reply
   * whose host takes steers, such as to register the files with the agent; it throws to refuse.
   * A refused message is kept, a new one first in the queue and a queued one in its place, and the
   * error reaches the caller. An idle send or a steer that waits in the queue is not prepared. It
   * must not command the controller.
   */
  prepare?: ((message: ChatQueuedMessage) => void) | undefined;
}

/** The reader's change to a queue. Edits carry the complete saved content and reorders the final order. */
export type ChatQueueOperation =
  | {
      type: 'edit';
      id: string;
      text: string;
      tokens: readonly ChatTextToken[];
      attachments: readonly AttachmentData[];
    }
  | { type: 'remove'; id: string }
  | { type: 'reorder'; ids: readonly string[] };

/** A message the reader sent while a reply was running, waiting to go out. */
export interface ChatQueuedMessage extends ChatOutgoingMessage {
  id: string;
  /** The files it carries. */
  attachments?: readonly AttachmentData[] | undefined;
  /**
   * The reader steered with it while the running reply could not take it, so it waits first in
   * the queue for the reply to end; its Steer button shows a spinner meanwhile (UIC-CHAT-3.4).
   */
  isSteer?: boolean | undefined;
}

/** What `send` receives besides the conversation. */
export interface ChatSendContext {
  /** Aborts when the reader stops the reply. */
  signal: AbortSignal;
  /**
   * Resolves with the reader's response to the approval request or question `id` the stream
   * asked with `await: true`. Rejects when the reply stops or fails.
   */
  waitFor: (id: string) => Promise<ChatReaderResponse>;
  /**
   * Takes the reader's steers into this reply while it runs (UIC-CHAT-12.9): from now on,
   * Steer and Send now insert the reader's message into the conversation without stopping the
   * reply, hand it to `handler`, and the reply's events stream on into a new reply after it.
   * Calls and reasoning the reply started before go on where they are. A later handler replaces
   * this one; once the reply ends, none runs. Returns a function that takes the handler back.
   */
  onSteer: (handler: (message: ChatMessageData) => void) => () => void;
  /**
   * The approval level in force as the reply started, by id (UIC-CHAT-12.12); `undefined` without
   * the controller's `approvalLevels`. It stays the same for this reply.
   */
  approvalLevel: string | undefined;
}

/** Streams the assistant's reply to the conversation as library events. */
export type ChatSendFunction = (
  messages: readonly ChatMessageData[],
  context: ChatSendContext,
) => AsyncIterable<ChatStreamEvent>;

/** What `upload` receives besides the file. */
export interface ChatUploadContext {
  /** Aborts when the reader removes the file. */
  signal: AbortSignal;
  /** Reports the uploaded share, from 0 to 1. */
  onProgress: (progress: number) => void;
}

type UploadStateField = 'id' | 'status' | 'progress' | 'error';

/** Metadata returned by the host, including an optional `remoteId` for the stored file. */
export type ChatUploadResult = Partial<Omit<AttachmentData, UploadStateField>> & {
  [field in UploadStateField]?: never;
};

/** Resolves with the uploaded file's metadata. Reject to report an upload failure. */
export type ChatUploadFunction = (
  file: File,
  context: ChatUploadContext,
) => Promise<ChatUploadResult>;

/** How much of what the model reads at once a conversation takes. */
export interface ChatContextUsage {
  /** The tokens of the conversation, with the instructions and tools sent along. */
  tokens: number;
  /** The most tokens the model reads, when known. */
  window?: number | undefined;
}

/** The controller's state, which the hook renders. */
export interface ChatControllerState {
  /** Changes on reset even when the host reuses every message and request id. */
  conversation: string;
  messages: readonly ChatMessageData[];
  /** A reply is running. */
  isPending: boolean;
  /** The reply the controller last streamed into, which it retries and reads the status of. */
  replyId: string | undefined;
  queue: readonly ChatQueuedMessage[];
  /** The files the composer holds for the next message. */
  attachments: readonly AttachmentData[];
  /** The tools the reader always allows, while the host does not control them. */
  alwaysAllowed: readonly string[];
  /** What the last `usage` event or completed compaction said of the room the conversation takes. */
  contextUsage: ChatContextUsage | undefined;
  /** What the replies used: the models, the model's work time and the tokens (UIC-CHAT-12.17). */
  sessionInfo: ChatSessionInfo;
  /** What the voice controls show: the setup, the session's status and the turns being spoken. */
  voice: ChatVoiceStore;
}

/** The host's options as the controller reads them, latest first. */
export interface ChatEngineConfig {
  send: ChatSendFunction;
  currentUserId: string;
  assistantId: string;
  upload?: ChatUploadFunction | undefined;
  alwaysAllowed?: readonly string[] | undefined;
  onAlwaysAllowedChange?: ((tools: readonly string[]) => void) | undefined;
  /** The approval level in force, by id, which a reply reads as it starts. */
  approvalLevel?: string | undefined;
  /** Whether the approval level in force approves every request without asking. */
  autoApproves?: boolean | undefined;
  /** The error a failed reply shows when the failure has no message. */
  failureText: string;
  /** The provider clock (`useClock`), which dates messages and times reasoning and tool calls. */
  getNow: () => Date;
  /** Does what the reader asks of a voice session; without it nothing of voice shows. */
  voice?: ChatVoiceHandler | undefined;
  /** What the host offers for voice, which replaces the controller's whenever it changes. */
  voiceSetup?: ChatVoiceSetup | undefined;
  /** Receives the setup with the reader's choices and the host's device lists, to store them. */
  onVoiceSetupChange?: ((setup: ChatVoiceSetup) => void) | undefined;
  /** Receives each spoken turn as it becomes a message, to store with the conversation. */
  onSpokenTurn?: ((turn: ChatSpokenTurn) => void) | undefined;
  /** The error a failed voice session shows when the host gives no reason. */
  voiceFailureText?: string | undefined;
}

/** One running reply. */
export interface ChatRun {
  /** The reply it streams into now; a steer moves it to a new reply. */
  replyId: string;
  /**
   * The replies it streamed into before the reader steered, oldest first: their calls and
   * reasoning go on there.
   */
  readonly earlier: string[];
  /** Takes the reader's steers, once the host gives a handler. */
  steer: ((message: ChatMessageData) => void) | undefined;
  readonly controller: AbortController;
  /** The responses `waitFor` hands over, by part id. */
  readonly waiters: Map<string, Deferred<ChatReaderResponse>>;
  /** The parts the stream asked with `await: true`. */
  readonly awaited: Map<string, ChatReaderResponse['type']>;
  /** When each reasoning part and tool call started. */
  readonly starts: Map<string, number>;
  /** The reply with the events streamed since the last write to the conversation, if any. */
  pending: ChatMessageData | undefined;
  /** Cancels the scheduled write of `pending`. */
  cancelFlush: (() => void) | undefined;
  /** How many of the host's `waitFor` calls wait for the reader now, while the model does not work. */
  readerWaits: number;
}

/** A reply that stopped streaming, for now or for good. */
export interface ChatSettled {
  replyId: string;
  /** It ended by itself rather than stopping or failing. */
  isComplete: boolean;
}

/** The object URL that shows an image file, and the file, to make another once it is released. */
interface ChatPreview {
  readonly file: File;
  readonly url: string;
}

/** The state the controller's modules share. */
export interface ChatEngineContext {
  readonly store: ValueStore<ChatControllerState>;
  readonly getConfig: () => ChatEngineConfig;
  readonly createId: () => string;
  readonly uploads: Map<string, { file: File; controller: AbortController }>;
  /** The object URLs that show image files not sent yet, in the composer and the queue, by id. */
  readonly previews: Map<string, ChatPreview>;
  /** Responses to other replies wait here until the active stream succeeds. */
  readonly continuations: Map<string, Set<string>>;
  readonly requests: ChatRequests;
  isResetting: boolean;
  /** First events of unfinished calls, by reply and call ID. */
  readonly callStarts: Map<string, Map<string, number>>;
  run: ChatRun | undefined;
  /** The queued message the reader edits, which neither goes out nor steers until the edit ends. */
  editingQueuedId: string | undefined;
  /** The queue waits for that edit: its first message was due to go out while it was edited. */
  isHeldForEdit: boolean;
  /** The reply the last run streamed into, and its parts before, when it continued one. */
  lastRun: { replyId: string; baseParts?: readonly ChatPart[] | undefined } | undefined;
  /**
   * Called when a run ends, or when the reader answers a reply that is not running, to continue
   * the reply or send the next queued message.
   */
  onSettle: (settled: ChatSettled) => void;
  /** The voice session's mailbox, turn order and spoken requests. */
  readonly voice: VoiceInternals;
}

/** A promise with its settle functions. */
export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (cause: unknown) => void;
}

/** A promise settled from outside; an unawaited rejection is not reported as unhandled. */
export function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  promise.catch(() => {});
  return { promise, resolve, reject };
}

/**
 * A token unique to this session: a random UUID where the browser offers one (secure contexts),
 * else 16 random base-36 characters.
 */
function createSessionToken(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return uuid;
  let token = '';
  while (token.length < 16) token += Math.random().toString(36).slice(2);
  return token.slice(0, 16);
}

/** Ids unique across sessions, so stored messages never clash with new ones. */
export function createIdFactory(): () => string {
  const prefix = `chat-${createSessionToken()}`;
  let count = 0;
  return () => {
    count += 1;
    return `${prefix}-${count}`;
  };
}

/** Merges `patch` into the state. */
export function patchState(engine: ChatEngineContext, patch: Partial<ChatControllerState>) {
  engine.store.set({ ...engine.store.get(), ...patch });
}

export function replaceMessage(
  messages: readonly ChatMessageData[],
  id: string,
  update: (message: ChatMessageData) => ChatMessageData,
): readonly ChatMessageData[] {
  const index = messages.findLastIndex((message) => message.id === id);
  const message = messages[index];
  if (!message) return messages;
  const next = update(message);
  return next === message ? messages : messages.with(index, next);
}

/** Whether `run` streams into the message `id`, now or from before a steer. */
export function holdsReply(run: ChatRun | undefined, id: string): boolean {
  return run !== undefined && (run.replyId === id || run.earlier.includes(id));
}

/** The message `id` of the conversation as it stands. */
export function findMessage(engine: ChatEngineContext, id: string | undefined) {
  return id === undefined ? undefined : engine.store.get().messages.findLast((m) => m.id === id);
}

export function updateMessage(
  engine: ChatEngineContext,
  id: string,
  update: (message: ChatMessageData) => ChatMessageData,
) {
  const { messages } = engine.store.get();
  const next = replaceMessage(messages, id, update);
  if (next !== messages) patchState(engine, { messages: next });
}

/** The tools the reader always allows: the host's, else the controller's own. */
export function readAlwaysAllowed(engine: ChatEngineContext): readonly string[] {
  return engine.getConfig().alwaysAllowed ?? engine.store.get().alwaysAllowed;
}

/**
 * The reply the controller answers for: the one it streams or last streamed into, wherever the
 * host's updates put it, or, before it streamed any, the conversation's last message that was not
 * spoken: speech answers nothing.
 */
export function findCurrentReply(engine: ChatEngineContext): ChatMessageData | undefined {
  const { replyId, messages } = engine.store.get();
  return replyId === undefined
    ? messages.findLast((message) => !message.isSpoken)
    : findMessage(engine, replyId);
}
