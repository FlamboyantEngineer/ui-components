'use client';

import { useEffect, useMemo, useState } from 'react';
import { useClock, useText } from '../../core/provider.js';
import {
  chatControllerStrings,
  chatVoiceStrings,
  commonStrings,
  contentStrings,
  reviewStrings,
} from '../../core/strings/index.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { useStoreValue } from '../../utils/use-store-value.js';
import type { AttachmentData } from '../attachment/attachment.js';
import type { ChatApprovalLevel, ChatApprovalPickerProps } from './chat-approval-picker.js';
import { defaultCompactionShare, isCompacting, needsCompaction } from './chat-context-room.js';
import { useApprovalLevel } from './chat-controller-approval.js';
import type {
  ChatContextUsage,
  ChatEngineConfig,
  ChatQueuedMessage,
  ChatQueueOperation,
  ChatSendFunction,
  ChatSendOptions,
  ChatSteerOptions,
  ChatUploadFunction,
} from './chat-controller-state.js';
import {
  type ChatControllerVoice,
  type ChatControllerVoiceOptions,
  toVoice,
  useVoiceSetup,
  useVoiceView,
} from './chat-controller-voice.js';
import {
  type ChatControllerReaction,
  type ChatEngine,
  type ChatMessagesUpdate,
  createChatEngine,
} from './chat-engine.js';
import { type ChatMessageText, keepsPrompts, listPrompts } from './chat-model.js';
import type { ChatMessageData, ChatOutgoingMessage, ChatRequestTarget } from './chat-parts.js';
import type { ChatQuestionAnswer } from './chat-question.js';
import type { ChatSessionInfo } from './chat-session-info.js';
import type { ChatVoiceView } from './chat-voice-model.js';

export type {
  ChatContextUsage,
  ChatQueuedMessage,
  ChatQueueOperation,
  ChatSendContext,
  ChatSendFunction,
  ChatSendOptions,
  ChatSteerOptions,
  ChatUploadContext,
  ChatUploadFunction,
  ChatUploadResult,
} from './chat-controller-state.js';
export type { ChatControllerVoice, ChatControllerVoiceOptions } from './chat-controller-voice.js';
export type { ChatControllerReaction, ChatMessagesUpdate } from './chat-engine.js';
export type { ChatRequestTarget } from './chat-parts.js';
export type {
  ChatApprovalResponse,
  ChatQuestionResponse,
  ChatReaderResponse,
} from './chat-reply.js';
export type { ChatStreamContext, ChatStreamEvent, ChatStreamEventType } from './chat-stream.js';
export type { ChatSpokenSendOptions } from './chat-voice-spoken.js';
export type { ChatVoiceContext, ChatVoiceHandler } from './chat-voice-store.js';

export interface ChatControllerOptions extends ChatControllerVoiceOptions {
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
  /**
   * Shows the assistant's updates between its steps (`update-delta`) in the chat, as by default,
   * or leaves them out with `false`, at any time, also while a reply runs (UIC-CHAT-12.11). The
   * conversation keeps them either way, so they come back in their place.
   */
  showUpdates?: boolean | undefined;
  /**
   * The host's approval levels, offered in the composer's approval picker (UIC-CHAT-12.12): how
   * much the assistant may do without asking. The first available one is in force until the reader
   * chooses. Without them no picker shows and every request asks.
   */
  approvalLevels?: readonly ChatApprovalLevel[] | undefined;
  /** The approval level in force, by id (controlled). Uncontrolled, the choice lasts across resets. */
  approvalLevel?: string | undefined;
  /** Receives the id of the approval level the reader chooses. */
  onApprovalLevelChange?: ((level: string) => void) | undefined;
  /**
   * The share of the model's window, from 0 to 1, at which `needsCompaction` asks the host to
   * condense the conversation (UIC-CHAT-12.13). Defaults to 0.8.
   */
  compactsAt?: number | undefined;
  /**
   * Offers the session's details in the composer, behind an information button: the providers and
   * models that answered, how long the model worked and the tokens it consumed (UIC-CHAT-12.17).
   */
  showSessionInfo?: boolean | undefined;
}

/** Spread into Chat. Saved callbacks expire on reset, including actions from the composer. */
export interface ChatControllerProps {
  messages: readonly ChatMessageData[];
  /** Changes on every reset, even when the replacement uses the same message IDs. */
  sessionKey: string;
  /** Whether the chat shows the assistant's updates between its steps. */
  showUpdates: boolean;
  /** The draft, queue and upload actions for Chat’s composer. */
  composer: ChatControllerComposer;
  /** Whether the controller can currently retry this message. */
  canRetry: (message: ChatMessageData) => boolean;
  /** Runs the controller's reply again when `messageId` is that reply and it failed. */
  onRetry: (messageId: string) => void;
  /** The voice controls' view of the session; set only with the controller's `voice`. */
  voice?: ChatVoiceView | undefined;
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
}

/** Composer props for a single conversation, including queue and attachment commands. */
export interface ChatControllerComposer {
  /** A reply is running. */
  isPending: boolean;
  /**
   * Sends the reader's message, or queues it while a reply runs. It takes what the composer sends,
   * a blank message too when the chat's `allowsEmptySubmit` lets one through.
   */
  onSend: (message: ChatOutgoingMessage) => void;
  /**
   * Steers with the reader's message at once, ahead of the queue, without stopping the running
   * reply: into it when its host takes steers (`context.onSteer`), else first in the queue.
   */
  onSendNow: (message: ChatOutgoingMessage) => void;
  /** Steers with the queued message `id` as `onSendNow` does, ahead of the rest of the queue. */
  onSteer: (id: string) => void;
  /** Stops the running reply. */
  onStop: () => void;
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
  /** The approval picker over the host's levels; set only with `approvalLevels`. */
  approvalPicker?: ChatApprovalPickerProps | undefined;
  /** What the replies used, behind the composer's information button; set only with `showSessionInfo`. */
  sessionInfo?: ChatSessionInfo | undefined;
}

export interface ChatController {
  messages: readonly ChatMessageData[];
  /** A reply is running. */
  isPending: boolean;
  /** The messages waiting for the running reply to end. */
  queue: readonly ChatQueuedMessage[];
  /** The approval level in force, by id; `undefined` without `approvalLevels`. */
  approvalLevel: string | undefined;
  /** Puts the listed approval level `id` in force, such as one stored with the conversation. */
  setApprovalLevel: (id: string) => void;
  /** What the assistant is doing while its reply runs, such as `Searching recipes…`. */
  statusText: string | undefined;
  /**
   * Sends the reader's message, or queues it while a reply runs, with the message it quotes. A blank
   * message without files is dropped unless `options.allowsEmpty`.
   */
  send: (message: ChatOutgoingMessage, options?: ChatSendOptions) => void;
  /**
   * Steers with the reader's message at once, ahead of the queue, without stopping the running
   * reply: into it when its host takes steers (`context.onSteer`), else first in the queue.
   * `options.prepare` readies the message before it goes into the reply and can refuse it.
   */
  sendNow: (message: ChatOutgoingMessage, options?: ChatSendOptions & ChatSteerOptions) => void;
  /**
   * Steers with the queued message `id` as `sendNow` does, ahead of the rest of the queue, once
   * `options.prepare` accepted it.
   */
  steer: (id: string, options?: ChatSteerOptions) => void;
  /** Stops the running reply, keeping what it streamed. */
  stop: () => void;
  /** Runs the turn of the controller's reply again after it failed. */
  retry: () => void;
  /**
   * Edits the conversation as it stands, such as to add a reaction or older messages; the running
   * reply, the queue and the uploads carry on. Invalidating an awaited prompt fails its run.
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
  /**
   * How much of what the model reads at once the conversation takes, as the last `usage` event or
   * completed compaction said; none before (UIC-CHAT-12.13).
   */
  contextUsage: ChatContextUsage | undefined;
  /**
   * Puts back the usage of a stored conversation, or forgets it with `undefined`, as when another
   * model with another window takes over.
   */
  setContextUsage: (usage: ChatContextUsage | undefined) => void;
  /**
   * What the replies used since the conversation started or was put back: the models that answered,
   * the model's work time and the tokens it consumed, as `model` and `tokens` events said
   * (UIC-CHAT-12.17).
   */
  sessionInfo: ChatSessionInfo;
  /** Puts back the details of a stored conversation, or starts them over with `undefined`. */
  setSessionInfo: (info: ChatSessionInfo | undefined) => void;
  /**
   * Whether the host should condense the conversation before its next request to the model: the
   * conversation takes `compactsAt` of the window or more and no compaction runs. It reads the
   * latest state, so `send` can ask it between the steps of one reply.
   */
  needsCompaction: () => boolean;
  /** The running reply condenses the conversation now. */
  isCompacting: boolean;
  /** The voice session; `undefined` without the controller's `voice` handler. */
  voice: ChatControllerVoice | undefined;
  /** Everything a chat needs, to spread into it. */
  props: ChatControllerProps;
}

type ChatEngineState = ReturnType<ChatEngine['store']['get']>;

/** The reply the controller streams into, wherever it stands in the conversation. */
function findReply({ messages, replyId }: ChatEngineState) {
  return messages.findLast((message) => message.id === replyId);
}

/** Props handed to custom controls keep the session that produced them, even outside Chat. */
function bindActions(engine: ChatEngine, conversation: string) {
  const isCurrent = () => engine.store.get().conversation === conversation;
  function bind<Args extends unknown[]>(action: (...args: Args) => void) {
    return (...args: Args) => {
      if (isCurrent()) action(...args);
    };
  }
  return {
    canRetry: (message: ChatMessageData) => isCurrent() && engine.canRetry(message),
    onRetry: bind(engine.retry),
    ...engine.responses(conversation),
    composer: {
      onSend: bind((message: ChatOutgoingMessage) => engine.send(message, composerSend)),
      onSendNow: bind((message: ChatOutgoingMessage) => engine.sendNow(message, composerSend)),
      onSteer: bind((id: string) => engine.steer(id)),
      onStop: bind(engine.stop),
      onQueueChange: bind(engine.setQueue),
      onQueuedEditChange: bind(engine.setEditingQueued),
      onAttach: bind(engine.attach),
      onRemoveAttachment: bind(engine.removeAttachment),
      onRetryAttachment: bind(engine.retryAttachment),
    },
  };
}

function useChatProps(
  engine: ChatEngine,
  state: ReturnType<ChatEngine['store']['get']>,
  options: Pick<ChatControllerOptions, 'currentUserId' | 'upload' | 'showUpdates'> & {
    approvalPicker: ChatApprovalPickerProps | undefined;
    sessionInfo: ChatSessionInfo | undefined;
    hasVoice: boolean;
  },
): ChatControllerProps {
  const { messages, isPending, queue, attachments, conversation } = state;
  const actions = useMemo(() => bindActions(engine, conversation), [engine, conversation]);
  const {
    currentUserId,
    upload,
    showUpdates = true,
    approvalPicker,
    sessionInfo,
    hasVoice,
  } = options;
  const canUpload = upload !== undefined;
  const input = useEqualValue({ messages, currentUserId }, keepsPrompts);
  const prompts = useMemo(() => listPrompts(input.messages, input.currentUserId), [input]);
  const history = useStableArray(prompts);
  const voice = useVoiceView(engine, state.voice, { conversation, hasVoice });
  return useMemo(
    () => ({
      ...actions,
      ...(voice && { voice }),
      messages,
      sessionKey: conversation,
      showUpdates,
      composer: {
        ...actions.composer,
        isPending,
        queue,
        history,
        attachments,
        onAttach: canUpload ? actions.composer.onAttach : undefined,
        onRemoveAttachment: canUpload ? actions.composer.onRemoveAttachment : undefined,
        onRetryAttachment: canUpload ? actions.composer.onRetryAttachment : undefined,
        ...(approvalPicker && { approvalPicker }),
        ...(sessionInfo && { sessionInfo }),
      },
    }),
    [
      actions,
      voice,
      messages,
      conversation,
      showUpdates,
      isPending,
      queue,
      history,
      attachments,
      canUpload,
      approvalPicker,
      sessionInfo,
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
  const strings = useText(
    chatControllerStrings,
    chatVoiceStrings,
    commonStrings,
    contentStrings,
    reviewStrings,
  );
  const { getNow } = useClock();
  const approval = useApprovalLevel(options);
  const config = useLatest<ChatEngineConfig>({
    ...options,
    approvalLevel: approval.level?.id,
    autoApproves: approval.level?.autoApproves === true && approval.level.isDisabled !== true,
    failureText: strings.chatReplyFailed,
    voiceFailureText: strings.chatVoiceFailed,
    getNow,
  });
  const [engine] = useState(() =>
    createChatEngine(() => config.current, options.initialMessages ?? []),
  );
  useEffect(() => {
    engine.connect();
    return () => engine.dispose();
  }, [engine]);
  const state = useStoreValue(engine.store);
  useVoiceSetup(engine, options.voiceSetup);
  const hasVoice = options.voice !== undefined;
  const compactsAt = useLatest(options.compactsAt ?? defaultCompactionShare);
  const props = useChatProps(engine, state, {
    currentUserId: options.currentUserId,
    upload: options.upload,
    showUpdates: options.showUpdates,
    sessionInfo: options.showSessionInfo === true ? state.sessionInfo : undefined,
    approvalPicker: approval.picker,
    hasVoice,
  });
  return {
    messages: state.messages,
    isPending: state.isPending,
    queue: state.queue,
    approvalLevel: approval.level?.id,
    setApprovalLevel: approval.choose,
    statusText: state.isPending ? findReply(state)?.statusText : undefined,
    send: engine.send,
    sendNow: engine.sendNow,
    steer: engine.steer,
    stop: engine.stop,
    retry: () => engine.retry(),
    updateMessages: engine.updateMessages,
    setReaction: engine.setReaction,
    resetConversation: engine.resetConversation,
    contextUsage: state.contextUsage,
    setContextUsage: engine.setContextUsage,
    sessionInfo: state.sessionInfo,
    setSessionInfo: engine.setSessionInfo,
    needsCompaction: () => needsCompaction(engine.store.get(), compactsAt.current),
    isCompacting: isCompacting(state),
    voice: toVoice(engine, state.voice, hasVoice),
    props,
  };
}
