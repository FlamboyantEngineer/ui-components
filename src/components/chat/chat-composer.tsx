'use client';

import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CallbackResult } from '../../core/props.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { type AttachmentData, AttachmentList } from '../attachment/attachment.js';
import {
  MessageComposerAttachButton,
  MessageComposerEmojiButton,
} from '../message-composer/message-composer.js';
import {
  type MessageComposerHandle,
  RichMessageComposer,
  type RichMessageComposerProps,
} from '../message-composer/rich/rich-message-composer.js';
import { ComposerBanner, useBanner } from './chat-banner.js';
import {
  type ChatDraftOptions,
  type ChatMessageTextHandler,
  toComposerDraftProps,
  useChatComposerHandle,
} from './chat-composer-handle.js';
import { type ChatComposerHint, useChatComposerHint } from './chat-composer-hint.js';
import type { ChatQueuedMessage } from './chat-controller.js';
import type { ChatOutgoingMessage } from './chat-conversation.js';
import { chatHooks as hooks } from './chat-hooks.js';
import {
  type ChatMessageText,
  type ChatParticipantIndex,
  findLastOwnText,
  toComposerTokens,
  toMessageText,
} from './chat-model.js';
import { ChatModelPicker, type ChatModelPickerProps } from './chat-model-picker.js';
import type { ChatMessageData } from './chat-parts.js';
import { ChatProgressLine, useChatProgress } from './chat-progress.js';
import { ChatQueue, useChatQueueRemovals } from './chat-queue.js';
import { type ChatSendOptionsProps, useChatSendOptions } from './chat-send-options.js';
import { resolveChatSubmission, sendFromComposer } from './chat-submit.js';
import type { ChatState } from './use-chat-state.js';

/** The chat props the composer reads. */
export interface ChatComposerOptions
  extends
    ChatDraftOptions,
    ChatSendOptionsProps,
    Pick<
      RichMessageComposerProps,
      | 'isPending'
      | 'onStop'
      | 'isDisabled'
      | 'commands'
      | 'history'
      | 'onAttach'
      | 'shortcuts'
      | 'minRows'
      | 'maxRows'
      | 'getReference'
    > {
  /** Empty-draft wording, or a formatter receiving the composer's effective localized shortcut hint. */
  placeholder?: string | ((hint: ChatComposerHint) => string) | undefined;
  /**
   * Sends the reader's message: its text, mentions and commands, and the message it quotes
   * (`replyTo`) when the reader replies to one. Without it there is no composer. A returned promise
   * holds the message, its tokens and the quote until it settles: they clear once it resolves, and
   * stay for another try when it rejects.
   */
  onSend?: ((message: ChatOutgoingMessage) => CallbackResult) | undefined;
  /**
   * Sends the reader's message at once while a reply runs (the composer's `sendNow` chord,
   * Ctrl+Enter by default), for a host that stops the reply and sends the message ahead of its
   * queue. It takes and settles as `onSend` does. Without it, that chord queues the message.
   */
  onSendNow?: ((message: ChatOutgoingMessage) => CallbackResult) | undefined;
  /**
   * Called when `onSend`, `onSendNow`, `onEdit`, `onQueueChange` or `onSteer` throws or its promise
   * rejects; the composer keeps the message. Without it the error is rethrown.
   */
  onSendError?: ((cause: unknown) => void) | undefined;
  /** Sends a blank message too, as when context the host adds carries the request; a complete attachment allows it as well. */
  allowsEmptySubmit?: boolean | undefined;
  /**
   * Controls at the start of the row below the composer's input, such as its "+" menu button.
   * Defaults to the attach button (with `onAttach`) and, between people, the emoji button.
   */
  composerStartControls?: ReactNode;
  /** Controls at the end of the row below the composer's input, before Send unless they hold it. */
  composerEndControls?: ReactNode;
  /**
   * Draws a model and effort picker at the end of the composer's row, before the end controls,
   * with these props: the models, efforts and the choice.
   */
  modelPicker?: ChatModelPickerProps | undefined;
  /** Names the conversation, so the composer keeps its draft in the provider's storage. */
  conversationId?: string | undefined;
  /** Messages waiting for the running reply to end, shown above the composer. */
  queue?: readonly ChatQueuedMessage[] | undefined;
  /**
   * Replaces the queue when the reader edits or removes a queued message; lets them send while a
   * reply runs. A returned promise holds the edit, or shows the removal under way, until it settles.
   */
  onQueueChange?: ((queue: readonly ChatQueuedMessage[]) => CallbackResult) | undefined;
  /**
   * Sends the queued message `id` into the conversation now, for a host that stops the running
   * reply and sends it ahead of the rest of the queue; offers Steer on each queued message. A
   * returned promise shows the steer under way until it settles.
   */
  onSteer?: ((id: string) => CallbackResult) | undefined;
  /**
   * Called with the queued message the reader starts to edit, and with `undefined` when the edit
   * ends, so the host holds that message back meanwhile, from the queue and from Steer.
   */
  onQueuedEditChange?: ((id: string | undefined) => void) | undefined;
  /**
   * The icon of the line above the composer while the host takes time to accept a message, in place
   * of the clock glyph: `true` for the library's spinner, or an element.
   */
  progressIcon?: ReactNode;
  /** The files attached to the next message. */
  attachments?: readonly AttachmentData[] | undefined;
  /** Removes a file from the next message. */
  onRemoveAttachment?: ((id: string) => void) | undefined;
  /** Uploads a failed file of the next message again. */
  onRetryAttachment?: ((id: string) => void) | undefined;
  /** Saves the reader's edit of their message; offers Edit on their messages in chats between people. */
  onEdit?: ChatMessageTextHandler | undefined;
  /**
   * Offers Reply, which quotes a message in the next message `onSend` sends (its `replyTo`): on
   * every message between people, and on finished messages with text in an assistant chat.
   */
  allowsReply?: boolean | undefined;
}

export interface ChatComposerProps {
  options: ChatComposerOptions;
  state: ChatState;
  messages: readonly ChatMessageData[];
  participants: ChatParticipantIndex;
  currentUserId: string;
  isAssistantChat: boolean;
}

/** A message as the composer reads and sends it: Markdown text and its tokens. */
type ComposerMessage = NonNullable<RichMessageComposerProps['editValue']>;

/** The text the composer edits: the reader's message or a queued one, kept while its session and target are. */
function useEditValue({ state, messages, options }: ChatComposerProps) {
  const { editing } = state;
  let source: ChatMessageText | undefined;
  if (editing?.kind === 'message') {
    const message = messages.find((entry) => entry.id === editing.id);
    source = message && toMessageText(message);
  } else if (editing) {
    const entry = options.queue?.find((item) => item.id === editing.id);
    source = entry && { text: entry.text, tokens: toComposerTokens(entry.tokens ?? []) };
  }
  // A new value restarts the edit, so it changes with the edit's session and target (its
  // conversation, kind and id) only: another message with the same words restarts, while a reaction,
  // or the host applying a save the reader goes on editing after, does not.
  const target =
    source && editing
      ? JSON.stringify([options.conversationId, state.session, editing.kind, editing.id])
      : null;
  const [held, setHeld] = useState<{ target: string; value: ComposerMessage } | null>(null);
  if (target === null || !source) {
    if (held !== null) setHeld(null);
    return undefined;
  }
  if (held?.target === target) return held.value;
  const next = { target, value: { text: source.text, tokens: [...source.tokens] } };
  setHeld(next);
  return next.value;
}

/**
 * The edit and the reply, each kept only while what it targets is still there. Once the queued
 * message or message an edit edits is gone (sent from the queue, removed or deleted), or the message
 * a reply quotes is removed or deleted, it ends: the composer keeps its text and sends as usual, and
 * the target coming back does not bring it back.
 */
function useLiveTargets(props: ChatComposerProps) {
  const editValue = useEditValue(props);
  const { state, messages } = props;
  const isEditGone = state.editing !== null && editValue === undefined;
  const isReplyGone =
    state.replyingId !== null &&
    !messages.some((message) => message.id === state.replyingId && !message.isDeleted);
  const { cancelEdit, cancelReply } = state;
  useEffect(() => {
    if (isEditGone) cancelEdit();
  }, [isEditGone, cancelEdit]);
  useEffect(() => {
    if (isReplyGone) cancelReply();
  }, [isReplyGone, cancelReply]);
  if (!isEditGone && !isReplyGone) return { editValue, props };
  const live = {
    ...state,
    editing: isEditGone ? null : state.editing,
    replyingId: isReplyGone ? null : state.replyingId,
  };
  return { editValue, props: { ...props, state: live } };
}

/** The people `@` mentions: every participant but the reader. */
function useMentions({ participants, currentUserId }: ChatComposerProps) {
  return useMemo(
    () =>
      [...participants.values()].flatMap((participant) => {
        if (!(participant.id !== currentUserId)) return [];
        const { id, name, src, initials, colorKey } = participant;
        return [
          {
            id,
            label: name,
            src,
            initials,
            colorKey,
          },
        ];
      }),
    [participants, currentUserId],
  );
}

/**
 * Up in an empty composer edits the newest queued message while there is one, else the reader's
 * last message, between people with `onEdit`.
 */
function toEditLast({
  options,
  state,
  messages,
  currentUserId,
  isAssistantChat,
}: ChatComposerProps) {
  const queued = options.onQueueChange ? options.queue?.at(-1) : undefined;
  if (queued) return () => state.startEdit({ kind: 'queued', id: queued.id });
  if (isAssistantChat || !options.onEdit) return undefined;
  const last = findLastOwnText(messages, currentUserId);
  return last ? () => state.startEdit({ kind: 'message', id: last.id }) : undefined;
}

/**
 * The files of the next message, removable, with Retry for failed uploads; a disabled composer
 * shows them without Remove and Retry.
 */
function renderAttachments({ options, state }: ChatComposerProps) {
  if (!options.attachments?.length) return undefined;
  const isEditable = !options.isDisabled;
  return (
    <AttachmentList
      attachments={options.attachments}
      onRemove={isEditable ? options.onRemoveAttachment : undefined}
      onRetry={isEditable ? options.onRetryAttachment : undefined}
      finalFocus={state.composerRef}
    />
  );
}

/** The end controls: the model picker, when given, then the host's own. */
function renderEndControls(options: ChatComposerOptions): ReactNode {
  if (!options.modelPicker) return options.composerEndControls;
  return (
    <>
      <ChatModelPicker {...options.modelPicker} />
      {options.composerEndControls}
    </>
  );
}

/** The host's start controls, else the attach button and, between people, the emoji button. */
function renderStartControls({ options, isAssistantChat }: ChatComposerProps) {
  if (options.composerStartControls !== undefined) return options.composerStartControls;
  return (
    <>
      <MessageComposerAttachButton />
      {isAssistantChat ? null : <MessageComposerEmojiButton />}
    </>
  );
}

/** Blank messages send when the host allows them or a complete attachment carries the message. */
function allowsEmptySubmit({ options }: ChatComposerProps) {
  const hasFile = options.attachments?.some((entry) => entry.status === 'complete');
  return Boolean(options.allowsEmptySubmit || hasFile);
}

function cancelReplyOnEscape(event: KeyboardEvent, state: ChatState) {
  // A composing Escape cancels the input method's candidate, not the reply.
  if (isComposingKey(event.nativeEvent)) return;
  if (event.key !== 'Escape' || state.replyingId === null) return;
  // Handled, so an overlay around the chat stays open for the next Escape.
  event.preventDefault();
  state.cancelReply();
}

/**
 * The queue of follow-ups, the line saying what waits for the host, then the rich composer: mentions of the other participants, the host's
 * commands, a per-conversation draft, Up to edit the newest queued message, the reader's last
 * message (between people) or to recall earlier prompts (with an assistant), sending now while a
 * reply runs, the reply and edit banners, attachments, the host's
 * controls below the input, and Stop.
 */
export function ChatComposer(given: ChatComposerProps) {
  const { editValue, props } = useLiveTargets(given);
  const { options, state, isAssistantChat } = props;
  const { setComposer, cancelEdit } = state;
  const bannerId = useId();
  const banner = useBanner(props);
  const mentions = useMentions(props);
  const composerRef = useRef<MessageComposerHandle>(null);
  const progress = useChatProgress(options.conversationId);
  const removals = useChatQueueRemovals(options.conversationId);
  const sendOptions = useChatSendOptions(options);
  const submission = resolveChatSubmission(props, sendOptions.steers);
  const hint = useChatComposerHint(options, sendOptions.shortcuts, submission.action);
  const sendContext = {
    track: progress.track,
    readQueue: () => removals.without(options.queue ?? []),
    readShown: () => composerRef.current?.getValue(),
  };
  const reportDraft = useChatComposerHandle({
    handleRef: options.composerHandleRef,
    composerRef,
    conversationId: options.conversationId,
    onDraftChange: options.onDraftChange,
    focusComposer: state.focusComposer,
  });
  if (!options.onSend) return null;

  return (
    <div {...hooks.slot('compose')}>
      <ChatProgressLine action={progress.action} icon={options.progressIcon} />
      <ChatQueue options={options} state={state} track={progress.track} removals={removals} />
      <RichMessageComposer
        ref={setComposer}
        handleRef={composerRef}
        onChange={reportDraft}
        className={hooks.slotClass('composer')}
        placeholder={
          typeof options.placeholder === 'function'
            ? options.placeholder(hint)
            : options.placeholder
        }
        isDisabled={options.isDisabled}
        isPending={options.isPending}
        onStop={options.onStop}
        allowsPendingSubmit={options.onQueueChange !== undefined}
        mentions={mentions}
        commands={options.commands}
        getReference={options.getReference}
        {...toComposerDraftProps(options)}
        history={isAssistantChat ? options.history : undefined}
        onEditLast={toEditLast(props)}
        persistKey={options.conversationId ? `chat-draft:${options.conversationId}` : undefined}
        editValue={editValue}
        onCancel={cancelEdit}
        banner={banner ? <ComposerBanner id={bannerId} banner={banner} /> : undefined}
        aria-describedby={banner ? bannerId : undefined}
        onAttach={options.onAttach}
        attachments={renderAttachments(props)}
        allowsEmptySubmit={allowsEmptySubmit(props)}
        shortcuts={sendOptions.shortcuts}
        menuSections={sendOptions.menuSections}
        minRows={options.minRows}
        maxRows={options.maxRows}
        startControls={renderStartControls(props)}
        endControls={renderEndControls(options)}
        onKeyDown={(event) => cancelReplyOnEscape(event, state)}
        onSubmit={(message) => sendFromComposer(props, message, { ...sendContext, submission })}
        onSubmitNow={
          options.onSendNow &&
          ((message) =>
            sendFromComposer(props, message, { ...sendContext, submission: { action: 'steer' } }))
        }
        onSubmitError={options.onSendError}
      />
    </div>
  );
}
