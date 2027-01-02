'use client';

import { type KeyboardEvent, memo, type ReactNode, useId, useMemo, useRef } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import type { AttachmentData } from '../attachment/attachment.js';
import {
  MessageComposerAttachButton,
  MessageComposerEmojiButton,
} from '../message-composer/message-composer.js';
import {
  RichComposer,
  type RichMessageComposerProps,
} from '../message-composer/rich/rich-message-composer.js';
import { ChatApprovalPicker, type ChatApprovalPickerProps } from './chat-approval-picker.js';
import { ComposerBanner, useBanner } from './chat-banner.js';
import { useComposerAttachments } from './chat-composer-attachments.js';
import {
  ChatDraftLoad,
  type ChatDraftOptions,
  type ChatMessageTextHandler,
  toComposerDraftProps,
  useChatComposerHandle,
} from './chat-composer-handle.js';
import { type ChatComposerHint, useChatComposerHint } from './chat-composer-hint.js';
import { useLiveTargets } from './chat-composer-targets.js';
import type { ChatQueuedMessage, ChatQueueOperation } from './chat-controller.js';
import type { ChatOutgoingMessage } from './chat-conversation.js';
import { chatHooks as hooks } from './chat-hooks.js';
import type { ChatParticipantIndex } from './chat-model.js';
import { ChatModelPicker, type ChatModelPickerProps } from './chat-model-picker.js';
import type { ChatTextFormat } from './chat-part.js';
import type { ChatMessageData } from './chat-parts.js';
import { ChatProgressLine, useChatProgress } from './chat-progress.js';
import { ChatQueue, useChatQueueActions } from './chat-queue.js';
import { type ChatSendOptionsProps, useChatSendOptions } from './chat-send-options.js';
import type { ChatSessionInfo } from './chat-session-info.js';
import { useSessionInfoMenu } from './chat-session-info-menu.js';
import { resolveChatSubmission } from './chat-submit.js';
import type { ChatVoiceView } from './chat-voice-model.js';
import { ChatVoiceStart } from './chat-voice-start.js';
import type { ChatState } from './use-chat-state.js';

/** Settings for an enabled composer. Omit the entire composer for a read-only conversation. */
export interface ChatComposerConfig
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
    > {
  /** Empty-draft wording, or a formatter receiving the composer's effective localized shortcut hint. */
  placeholder?: string | ((hint: ChatComposerHint) => string) | undefined;
  /**
   * Sends the reader's message: its text, mentions and commands, and the message it quotes
   * (`replyTo`) when the reader replies to one. Without it there is no composer. A returned promise
   * holds the message, its tokens and the quote until it settles: they clear once it resolves, and
   * stay for another try when it rejects.
   */
  onSend: (message: ChatOutgoingMessage) => CallbackResult;
  /**
   * Sends the reader's message at once while a reply runs (the composer's `sendNow` chord,
   * Ctrl+Enter by default), for a host that steers with the message ahead of its queue, as the
   * controller does without stopping the reply. It takes and settles as `onSend` does. Without it, that chord queues the message.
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
  /**
   * Draws an approval picker after the composer's start controls, the host's or the chat's own,
   * with these props: the host's levels of how much the assistant may do without asking, and the
   * choice (UIC-CHAT-3.16).
   */
  approvalPicker?: ChatApprovalPickerProps | undefined;
  /**
   * Adds a Session info item to the composer's "+" menu, which shows what the session's replies
   * used: the providers, models, work time and tokens (UIC-CHAT-3.17).
   */
  sessionInfo?: ChatSessionInfo | undefined;
  /** Messages waiting for the running reply to end, shown above the composer. */
  queue?: readonly ChatQueuedMessage[] | undefined;
  /**
   * Receives the complete queue and the reader's edit, removal or reorder. A returned promise
   * holds that action until it settles. Also lets the reader send while a reply runs.
   */
  onQueueChange?:
    | ((queue: readonly ChatQueuedMessage[], operation: ChatQueueOperation) => CallbackResult)
    | undefined;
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

/** The editor also shares conversation identity and reference rendering with the transcript. */
export interface ChatComposerOptions
  extends
    Omit<ChatComposerConfig, 'onSend'>,
    Pick<RichMessageComposerProps, 'getReference' | 'webLinks'> {
  onSend?: ChatComposerConfig['onSend'] | undefined;
  /** Names the conversation, so the composer keeps its draft in the provider's storage. */
  conversationId?: string | undefined;
  /** The chat's voice, whose start button goes last among the end controls, before send. */
  voice?: ChatVoiceView | undefined;
}

export interface ChatComposerProps {
  options: ChatComposerOptions;
  state: ChatState;
  /** The reader's message being edited, while the conversation holds it. */
  edited: ChatMessageData | undefined;
  /** The message being replied to, while the conversation holds it. */
  replied: ChatMessageData | undefined;
  /** The reader's last message, for Up to edit, between people with `onEdit`. */
  lastOwnTextId: string | undefined;
  participants: ChatParticipantIndex;
  currentUserId: string;
  isAssistantChat: boolean;
  /** How the conversation's text parts are written, for the words of the quoted message. */
  textFormat: ChatTextFormat | undefined;
}

/** The people `@` mentions: every participant but the reader. */
function useMentions({ participants, currentUserId }: ChatComposerProps) {
  return useMemo(
    () =>
      [...participants.values()].flatMap((participant) => {
        if (participant.id === currentUserId) return [];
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
function toEditLast(
  { options, state, lastOwnTextId: id }: ChatComposerProps,
  actions: ReturnType<typeof useChatQueueActions>,
) {
  const queued = options.onQueueChange
    ? actions.available.findLast((entry) => !actions.busy.has(entry.id))
    : undefined;
  if (queued) return () => state.startEdit({ kind: 'queued', id: queued.id });
  return id === undefined ? undefined : () => state.startEdit({ kind: 'message', id });
}

/** The end controls: the model picker, when given, the host's own, then the voice start. */
function renderEndControls(options: ChatComposerOptions): ReactNode {
  if (!options.modelPicker && !options.voice) return options.composerEndControls;
  return (
    <>
      {options.modelPicker ? <ChatModelPicker {...options.modelPicker} /> : null}
      {options.composerEndControls}
      {options.voice ? (
        <ChatVoiceStart
          voice={options.voice}
          isDisabled={options.isDisabled}
          className={hooks.slotClass('voice-start')}
        />
      ) : null}
    </>
  );
}

/**
 * The host's start controls, else the attach button and, between people, the emoji button, then the
 * approval picker, when given.
 */
function renderStartControls({ options, isAssistantChat }: ChatComposerProps) {
  const start =
    options.composerStartControls === undefined ? (
      <>
        <MessageComposerAttachButton />
        {isAssistantChat ? null : <MessageComposerEmojiButton />}
      </>
    ) : (
      options.composerStartControls
    );
  if (!options.approvalPicker) return start;
  return (
    <>
      {start}
      <ChatApprovalPicker {...options.approvalPicker} />
    </>
  );
}

/** Where the conversation's draft is kept, for a conversation with an id. */
function toPersistKey(conversationId: string | undefined) {
  return conversationId === undefined ? undefined : `chat-draft:${conversationId}`;
}

/** The empty draft's wording, given or formatted from the shortcut hint. */
function toPlaceholder(options: ChatComposerOptions, hint: ChatComposerHint) {
  return typeof options.placeholder === 'function'
    ? options.placeholder(hint)
    : options.placeholder;
}

function cancelReplyOnEscape(event: KeyboardEvent, state: ChatState) {
  // A composing Escape cancels the input method's candidate, not the reply.
  if (isComposingKey(event.nativeEvent)) return;
  if (event.key !== 'Escape' || state.replyingId === null) return;
  // Handled, so an overlay around the chat stays open for the next Escape.
  event.preventDefault();
  state.cancelReply();
}

function useComposerActions(props: ChatComposerProps) {
  const { options, state } = props;
  const { composerRef, reportDraft, readShown } = useChatComposerHandle({
    handleRef: options.composerHandleRef,
    conversationId: options.conversationId,
    onDraftChange: options.onDraftChange,
    focusComposer: state.focusComposer,
  });
  const progress = useChatProgress(options.conversationId);
  const actions = useChatQueueActions(props, progress.track);
  const files = useComposerAttachments(props, Boolean(actions.pendingEdit));
  const sendOptions = useChatSendOptions(options);
  const composeRef = useRef<HTMLDivElement>(null);
  const session = useSessionInfoMenu(options.sessionInfo, composeRef);
  const menuSections = useMemo(
    () => [...sendOptions.menuSections, ...session.sections],
    [sendOptions.menuSections, session.sections],
  );
  const submission = resolveChatSubmission(props, {
    steers: sendOptions.steers,
    track: progress.track,
    saveQueued: actions.save,
    attachments: files.queued,
    readShown,
  });
  const hint = useChatComposerHint(options, sendOptions.shortcuts, submission);
  const menu = { composeRef, sections: menuSections, panel: session.panel };
  return {
    composerRef,
    progress,
    actions,
    files,
    sendOptions,
    submission,
    hint,
    reportDraft,
    menu,
  };
}

/**
 * The queue, acceptance progress and rich editor for this conversation. A streamed token changes
 * none of its props, so it does not draw again.
 */
export const ChatComposer = /* @__PURE__ */ memo(function ChatComposer(given: ChatComposerProps) {
  const { editValue, props, reply } = useLiveTargets(given);
  const { options, state, isAssistantChat } = props;
  const { setComposer, cancelEdit } = state;
  const bannerId = useId();
  const banner = useBanner(props, reply);
  const mentions = useMentions(props);
  const {
    composerRef,
    progress,
    actions,
    files,
    sendOptions,
    submission,
    hint,
    reportDraft,
    menu,
  } = useComposerActions(props);
  if (!options.onSend) return null;

  return (
    <div ref={menu.composeRef} {...hooks.slot('compose')}>
      <ChatProgressLine action={progress.action} icon={options.progressIcon} />
      <ChatQueue key={options.conversationId} options={options} state={state} actions={actions} />
      <RichComposer
        draftSession={
          state.replyingId === null
            ? undefined
            : {
                id: state.session,
                onAccepted: () => state.endReply(options.conversationId, state.session),
              }
        }
        ref={setComposer}
        handleRef={composerRef}
        onChange={reportDraft}
        className={hooks.slotClass('composer')}
        placeholder={toPlaceholder(options, hint)}
        isDisabled={options.isDisabled || actions.pendingEdit === 'remove'}
        isPending={options.isPending}
        onStop={options.onStop}
        allowsPendingSubmit={options.onQueueChange !== undefined}
        mentions={mentions}
        commands={options.commands}
        getReference={options.getReference}
        webLinks={options.webLinks}
        {...toComposerDraftProps(options)}
        history={isAssistantChat ? options.history : undefined}
        onEditLast={toEditLast(props, actions)}
        persistKey={toPersistKey(options.conversationId)}
        editValue={editValue}
        onCancel={cancelEdit}
        banner={banner ? <ComposerBanner id={bannerId} banner={banner} /> : undefined}
        aria-describedby={banner ? bannerId : undefined}
        onAttach={
          actions.pendingEdit || state.editing?.kind === 'message' ? undefined : options.onAttach
        }
        attachments={files.content}
        allowsEmptySubmit={options.allowsEmptySubmit || files.hasFile}
        shortcuts={sendOptions.shortcuts}
        menuSections={menu.sections}
        minRows={options.minRows}
        maxRows={options.maxRows}
        startControls={renderStartControls(props)}
        endControls={renderEndControls(options)}
        onKeyDown={(event) => cancelReplyOnEscape(event, state)}
        onSubmit={submission.onSubmit}
        onSubmitNow={submission.onSubmitNow}
        onSubmitError={options.onSendError}
      />
      {options.onDraftChange && (
        <ChatDraftLoad
          composerRef={composerRef}
          conversationId={options.conversationId}
          onDraftChange={options.onDraftChange}
        />
      )}
      {menu.panel}
    </div>
  );
});
