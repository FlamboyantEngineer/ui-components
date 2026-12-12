'use client';

import { useEffect, useMemo, useState } from 'react';
import { useClock, useText } from '../../core/provider.js';
import {
  chatControllerStrings,
  commonStrings,
  contentStrings,
  reviewStrings,
} from '../../core/strings/index.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { useStoreValue } from '../../utils/use-store-value.js';
import type { AttachmentData } from '../attachment/attachment.js';
import type {
  ChatEngineConfig,
  ChatQueuedMessage,
  ChatQueueOperation,
  ChatSendFunction,
  ChatSendOptions,
  ChatUploadFunction,
} from './chat-controller-state.js';
import {
  type ChatControllerReaction,
  type ChatEngine,
  type ChatMessagesUpdate,
  createChatEngine,
} from './chat-engine.js';
import { type ChatMessageText, listPrompts } from './chat-model.js';
import type { ChatMessageData, ChatOutgoingMessage, ChatRequestTarget } from './chat-parts.js';
import type { ChatQuestionAnswer } from './chat-question.js';

export type {
  ChatQueuedMessage,
  ChatQueueOperation,
  ChatSendContext,
  ChatSendFunction,
  ChatSendOptions,
  ChatUploadContext,
  ChatUploadFunction,
} from './chat-controller-state.js';
export type { ChatControllerReaction, ChatMessagesUpdate } from './chat-engine.js';
export type { ChatRequestTarget } from './chat-parts.js';
export type {
  ChatApprovalResponse,
  ChatQuestionResponse,
  ChatReaderResponse,
} from './chat-reply.js';
export type { ChatStreamContext, ChatStreamEvent, ChatStreamEventType } from './chat-stream.js';

export interface ChatControllerOptions {
  /** Streams the assistant's reply to the conversation, which ends with the reader's message. */
  send: ChatSendFunction;
  /** The reader's participant id, the author of the messages they send. */
  currentUserId: string;
  /** The assistant's participant id, the author of its replies. */
  assistantId: string;
  /** The conversation at first. */
  initialMessages?: readonly ChatMessageData[] | undefined;
  /** Uploads a file the reader attaches; without it, the reader cannot attach files. */
  upload?: ChatUploadFunction | undefined;
  /** The tools the reader always allows (controlled). Uncontrolled grants last until resetConversation. */
  alwaysAllowed?: readonly string[] | undefined;
  /** Receives the tools the reader always allows when Always allow adds one. */
  onAlwaysAllowedChange?: ((tools: readonly string[]) => void) | undefined;
}

/** What a chat needs from the controller, to spread into it. */
export interface ChatControllerProps {
  messages: readonly ChatMessageData[];
  /** A reply is running. */
  isPending: boolean;
  /**
   * Sends the reader's message, or queues it while a reply runs. It takes what the composer sends,
   * a blank message too when the chat's `allowsEmptySubmit` lets one through.
   */
  onSend: (message: ChatOutgoingMessage) => void;
  /** Stops the running reply and sends the reader's message at once, ahead of the queue. */
  onSendNow: (message: ChatOutgoingMessage) => void;
  /** Stops the running reply and sends the queued message `id` at once, ahead of the rest of the queue. */
  onSteer: (id: string) => void;
  /** Stops the running reply. */
  onStop: () => void;
  /** Runs the controller's reply again when `messageId` is that reply and it failed. */
  onRetry: (messageId: string) => void;
  /** Lets the tool call in the given message run once. */
  onApprove: (target: ChatRequestTarget) => void;
  /** Refuses the tool call in the given message, with the reader's reason. */
  onDeny: (target: ChatRequestTarget, reason?: string) => void;
  /** Lets the tool call in the given message run, and its tool run from then on without asking. */
  onAlwaysAllow: (target: ChatRequestTarget) => void;
  /** Records the reader's answers to the question card in the given message. */
  onAnswerQuestion: (target: ChatRequestTarget, answers: ChatQuestionAnswer[]) => void;
  /** Dismisses the question card in the given message. */
  onDismissQuestion: (target: ChatRequestTarget) => void;
  /** The messages waiting for the running reply to end. */
  queue: readonly ChatQueuedMessage[];
  /** Replaces the queue. Pass the chat's operation too so a save consumes its completed uploads. */
  onQueueChange: (queue: readonly ChatQueuedMessage[], operation?: ChatQueueOperation) => void;
  /** Records the queued message the reader edits, or `undefined` when the edit ends; it waits meanwhile. */
  onQueuedEditChange: (id: string | undefined) => void;
  /** The messages the reader sent, oldest first, with their pills, for the composer's recall. */
  history: readonly ChatMessageText[];
  /** The files the composer holds for the next message. */
  attachments: readonly AttachmentData[];
  /** Attaches and uploads files; set only with `upload`. */
  onAttach: ((files: File[]) => void) | undefined;
  /** Removes a file from the composer, aborting its upload; set only with `upload`. */
  onRemoveAttachment: ((id: string) => void) | undefined;
  /** Uploads a failed file again; set only with `upload`. */
  onRetryAttachment: ((id: string) => void) | undefined;
}

export interface ChatController {
  messages: readonly ChatMessageData[];
  /** A reply is running. */
  isPending: boolean;
  /** The messages waiting for the running reply to end. */
  queue: readonly ChatQueuedMessage[];
  /** What the assistant is doing while its reply runs, such as `Searching recipes…`. */
  statusText: string | undefined;
  /**
   * Sends the reader's message, or queues it while a reply runs, with the message it quotes. A blank
   * message without files is dropped unless `options.allowsEmpty`.
   */
  send: (message: ChatOutgoingMessage, options?: ChatSendOptions) => void;
  /** Stops the running reply and sends the reader's message at once, ahead of the queue. */
  sendNow: (message: ChatOutgoingMessage, options?: ChatSendOptions) => void;
  /** Stops the running reply and sends the queued message `id` at once, ahead of the rest of the queue. */
  steer: (id: string) => void;
  /** Stops the running reply, keeping what it streamed. */
  stop: () => void;
  /** Runs the turn of the controller's reply again after it failed. */
  retry: () => void;
  /**
   * Edits the conversation as it stands, such as to add a reaction or older messages; the running
   * reply, the queue and the uploads carry on.
   */
  updateMessages: (update: ChatMessagesUpdate) => void;
  /**
   * Adds the assistant's reaction to a message, or takes it back with `isReacted: false`; with
   * `participantId`, another participant's, such as another agent's.
   */
  setReaction: (reaction: ChatControllerReaction) => void;
  /**
   * Replaces the conversation (empty by default), such as to clear it or load another one, and
   * drops what the old one owned: the running reply, its waiters, the queue, the composer's files
   * and their uploads.
   */
  resetConversation: (messages?: readonly ChatMessageData[]) => void;
  /** Everything a chat needs, to spread into it. */
  props: ChatControllerProps;
}

/** The reply the controller streams into, wherever it stands in the conversation. */
function findReply({ messages, replyId }: ReturnType<ChatEngine['store']['get']>) {
  return messages.find((message) => message.id === replyId);
}

function useChatProps(
  engine: ChatEngine,
  state: ReturnType<ChatEngine['store']['get']>,
  options: Pick<ChatControllerOptions, 'currentUserId' | 'upload'>,
): ChatControllerProps {
  const { messages, isPending, queue, attachments, conversation } = state;
  const responses = useMemo(() => engine.responses(conversation), [engine, conversation]);
  const { currentUserId, upload } = options;
  const canUpload = upload !== undefined;
  const prompts = useMemo(() => listPrompts(messages, currentUserId), [messages, currentUserId]);
  const history = useStableArray(prompts);
  const { onSend, onSendNow } = useMemo(
    () => ({
      onSend: (message: ChatOutgoingMessage) => engine.send(message, composerSend),
      onSendNow: (message: ChatOutgoingMessage) => engine.sendNow(message, composerSend),
    }),
    [engine],
  );
  return useMemo(
    () => ({
      messages,
      isPending,
      onSend,
      onSendNow,
      onSteer: engine.steer,
      onStop: engine.stop,
      onRetry: engine.retry,
      ...responses,
      queue,
      onQueueChange: engine.setQueue,
      onQueuedEditChange: engine.setEditingQueued,
      history,
      attachments,
      onAttach: canUpload ? engine.attach : undefined,
      onRemoveAttachment: canUpload ? engine.removeAttachment : undefined,
      onRetryAttachment: canUpload ? engine.retryAttachment : undefined,
    }),
    [
      engine,
      messages,
      isPending,
      queue,
      history,
      attachments,
      canUpload,
      onSend,
      onSendNow,
      responses,
    ],
  );
}

/** The composer is the gate for blank messages: what it sends is meant to be sent. */
const composerSend: ChatSendOptions = { allowsEmpty: true };

/**
 * Turns a host's `send`, which streams library events, into a chat's state and callbacks: the
 * messages with their streaming reply, stop, retry, errors, a queue of follow-ups, approvals,
 * questions, prompt history and uploads. It keeps no backend of its own.
 */
export function useChatController(options: ChatControllerOptions): ChatController {
  const strings = useText(chatControllerStrings, commonStrings, contentStrings, reviewStrings);
  const { getNow } = useClock();
  const config = useLatest<ChatEngineConfig>({
    ...options,
    failureText: strings.chatReplyFailed,
    getNow,
  });
  const [engine] = useState(() =>
    createChatEngine(() => config.current, options.initialMessages ?? []),
  );
  useEffect(() => () => engine.dispose(), [engine]);
  const state = useStoreValue(engine.store);
  const props = useChatProps(engine, state, options);
  return {
    messages: state.messages,
    isPending: state.isPending,
    queue: state.queue,
    statusText: state.isPending ? findReply(state)?.statusText : undefined,
    send: engine.send,
    sendNow: engine.sendNow,
    steer: engine.steer,
    stop: engine.stop,
    retry: () => engine.retry(),
    updateMessages: engine.updateMessages,
    setReaction: engine.setReaction,
    resetConversation: engine.resetConversation,
    props,
  };
}
