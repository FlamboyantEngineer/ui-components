'use client';

import { type ReactNode, useMemo } from 'react';
import { useTimeZone } from '../../core/clock.js';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatMessageStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { readOwn } from '../../utils/read-own.js';
import { RetainedStateContext, useRetainedStateScope } from '../../utils/use-retained-state.js';
import {
  ChatDateSeparator,
  ChatTranscript,
  type ChatTranscriptProps,
  type ChatTranscriptScrollMode,
  ChatTypingIndicator,
  ChatUnreadDivider,
  groupChatMessages,
} from '../chat-transcript/chat-transcript.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import { ChatComposer, type ChatComposerOptions } from './chat-composer.js';
import { ChatHeader } from './chat-header.js';
import { chatHooks as hooks } from './chat-hooks.js';
import { type ChatMessageDisplayOptions, useMessageDisplay } from './chat-message-display.js';
import { type ChatMessageContext, ChatMessageView } from './chat-message-view.js';
import {
  type ChatParticipantIndex,
  findStatusText,
  indexParticipants,
  listReaders,
  listTypingNames,
} from './chat-model.js';
import type { ChatMessageData, ChatParticipant } from './chat-parts.js';
import { type ChatPreset, useChatPreset } from './chat-preset.js';
import { ChatSearchBar, ChatSearchToggle, useChatSearch } from './chat-search.js';
import { type ChatState, useChatState } from './use-chat-state.js';
import { type ChatMessageOptions, useMessageContext } from './use-message-context.js';

export type {
  ChatComposerContent,
  ChatComposerEditResult,
  ChatComposerHandle,
  ChatComposerInsertOptions,
  ChatComposerInsertResult,
  ChatDraft,
  ChatMessageTextHandler,
} from './chat-composer-handle.js';
export type { ChatComposerHint } from './chat-composer-hint.js';
export type { ChatHeaderProps } from './chat-header.js';
export { ChatHeader } from './chat-header.js';
export type { ChatThinkingUntil } from './chat-model.js';
export type { ChatPreset } from './chat-preset.js';

export interface ChatProps
  extends
    RefProps<HTMLDivElement>,
    BaseProps,
    AriaLabellingProps,
    ChatComposerOptions,
    ChatMessageOptions,
    ChatMessageDisplayOptions,
    Pick<
      ChatTranscriptProps,
      | 'emptyState'
      | 'transcriptOverlay'
      | 'isTranscriptInert'
      | 'presentation'
      | 'onLoadOlder'
      | 'hasOlder'
      | 'isLoadingOlder'
      | 'firstUnreadId'
      | 'onRead'
    > {
  /**
   * A ready-made kind of chat: `standard` for people talking, with or without assistants, without
   * the controls and parts that drive an assistant; `assistant` for a reader and an assistant,
   * without avatars. Options the host sets still win over the preset's defaults. Without it every
   * option is the host's.
   */
  preset?: ChatPreset | undefined;
  /** The conversation, oldest first. */
  messages: readonly ChatMessageData[];
  /**
   * How far apart, in milliseconds, one author's messages may be to group, so only the last shows
   * its time. Defaults to five minutes; another author's message always ends a group.
   */
  groupGap?: number | undefined;
  /**
   * Mount only the messages near the view, so a long conversation stays as quick as a short one.
   * Defaults to `true`; `false` keeps every message in the page, where the browser's own find
   * reaches it, at a cost that grows with the conversation.
   */
  virtualized?: boolean | undefined;
  /** Everyone who takes part, the reader included. An assistant among them makes an assistant chat. */
  participants: readonly ChatParticipant[];
  /** `anchor` keeps the reader's sent message at the top while the reply fills in below; `follow` keeps the latest in view. Defaults to `anchor` in an assistant chat, else `follow`. */
  scrollMode?: ChatTranscriptScrollMode | undefined;
  /** The message each participant has read up to, by participant id; their avatars show under it. */
  readPositions?: Readonly<Record<string, string>> | undefined;
  /** The participants typing now. */
  typingIds?: readonly string[] | undefined;
  /** The conversation's name; shows the header. */
  title?: string | undefined;
  /** Controls at the end of the header, such as the conversation's commands; shows the header. */
  headerActions?: ReactNode;
  /** Shows participant avatars in the header, independently of message avatars. Defaults to `true`. */
  showHeaderIdentity?: boolean | undefined;
  /** Offers the search within the conversation in the header; shows the header. */
  showSearch?: boolean | undefined;
  /**
   * A short note under the composer that stays with the conversation, such as how far to trust an
   * assistant's answers. The caller writes and translates it; without it nothing is drawn.
   */
  disclaimer?: ReactNode;
}

interface ChatModel {
  props: ChatProps;
  participants: ChatParticipantIndex;
  context: ChatMessageContext;
}

/** The transcript's children: date separators, the unread divider and the messages. */
function useSequence(
  {
    props,
    context,
    display,
  }: Omit<ChatModel, 'participants'> & { display: ChatMessageDisplayOptions },
  expanded: ChatState['expanded'],
) {
  const { messages, firstUnreadId, readPositions, currentUserId, groupGap } = props;
  const { participants } = context;
  const timeZone = useTimeZone();
  const { renderPart, getReference, toolRenderers, getNow } = props;
  const rendering = { renderPart, getReference, toolRenderers, getNow };
  const items = useMemo(
    () => groupChatMessages(messages, { firstUnreadId, timeZone, maxGap: groupGap }),
    [messages, firstUnreadId, timeZone, groupGap],
  );
  const byId = useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages]);
  const readers = useMemo(
    () => listReaders(readPositions, participants, currentUserId),
    [readPositions, participants, currentUserId],
  );
  return items.map((item) => {
    if (item.kind === 'date') {
      return <ChatDateSeparator key={item.key} date={item.date} getNow={getNow} />;
    }
    if (item.kind === 'unread') return <ChatUnreadDivider key={item.key} />;
    const { message } = item;
    return (
      <ChatMessageView
        key={item.key}
        message={message}
        groupPosition={item.groupPosition}
        quoted={message.replyTo === undefined ? undefined : byId.get(message.replyTo)}
        readers={readers.get(message.id)}
        expandedParts={readOwn(expanded, message.id)}
        context={context}
        rendering={rendering}
        display={display}
      />
    );
  });
}

/** Who is typing, below the transcript. */
function ChatTyping({ props, participants }: Omit<ChatModel, 'context'>) {
  return (
    <ChatTypingIndicator
      className={hooks.slotClass('typing')}
      names={listTypingNames(props.typingIds, participants, props.currentUserId)}
    />
  );
}

/** The header's line: who is typing, else what the assistant is doing. */
function useHeaderStatus({ props, participants }: Omit<ChatModel, 'context'>) {
  const strings = useText(chatMessageStrings);
  const typing = listTypingNames(props.typingIds, participants, props.currentUserId);
  return typing.length > 0 ? strings.chatTyping(typing) : findStatusText(props.messages);
}

/**
 * A whole conversation from the host's messages and callbacks: an optional header with the
 * participants, search and the host's controls; the transcript with date separators, grouping, the
 * unread divider, read receipts and each message's parts and commands, and in a reply that streams
 * what the assistant is thinking or doing; who is typing; the queue of follow-ups; the rich
 * composer, with an optional model picker among its tools; and an optional disclaimer under it. It serves assistant chats (streaming, tool calls, approvals, questions)
 * and chats between people alike, and holds no conversation state of its own: spread a
 * `useChatController`'s `props` into it, or pass your own.
 */
export function Chat(input: ChatProps) {
  const { props, isAssistantChat } = useChatPreset(input);
  const { ref } = props;
  const { messages, participants: list, currentUserId, className, id } = props;
  const participants = useMemo(() => indexParticipants(list), [list]);
  const state = useChatState(props.conversationId);
  const retained = useRetainedStateScope(props.conversationId);
  const search = useChatSearch(messages, props.isTranscriptInert);
  const context = useMessageContext(props, state, { participants, isAssistantChat });
  const display = useMessageDisplay(props);
  const sequence = useSequence({ props, context, display }, state.expanded);
  const headerStatus = useHeaderStatus({ props, participants });
  const showHeader = Boolean(props.title || props.headerActions || props.showSearch);
  const others = list.filter((participant) => participant.id !== currentUserId);
  const {
    'aria-label': ariaLabel,
    'aria-labelledby': labelledBy,
    'aria-describedby': describedBy,
    'aria-details': details,
  } = props;
  return (
    <div ref={ref} id={id} {...hooks.root({ className, props })}>
      {showHeader ? (
        <ChatHeader
          title={props.title ?? ''}
          participants={others}
          showIdentity={props.showHeaderIdentity}
          status={headerStatus}
          actions={
            <>
              {props.showSearch ? <ChatSearchToggle search={search} /> : null}
              {props.headerActions}
            </>
          }
        />
      ) : null}
      <ChatSearchBar search={search} />
      <RetainedStateContext value={retained}>
        <TextMatchProvider query={search.query} ignoreAccents>
          <ChatTranscript
            conversationId={props.conversationId}
            className={hooks.slotClass('transcript')}
            aria-label={ariaLabel ?? (labelledBy ? undefined : props.title || undefined)}
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            aria-details={details}
            emptyState={props.emptyState}
            transcriptOverlay={props.transcriptOverlay}
            isTranscriptInert={props.isTranscriptInert}
            presentation={props.presentation}
            scrollMode={props.scrollMode ?? (isAssistantChat ? 'anchor' : 'follow')}
            onEscape={props.onSend ? () => state.composerRef.current?.focus() : undefined}
            onLoadOlder={props.onLoadOlder}
            hasOlder={props.hasOlder}
            isLoadingOlder={props.isLoadingOlder}
            highlightedMessageId={search.highlightedId ?? state.jumpedId}
            firstUnreadId={props.firstUnreadId}
            onRead={props.onRead}
            virtualized={props.virtualized ?? true}
          >
            {sequence}
          </ChatTranscript>
        </TextMatchProvider>
      </RetainedStateContext>
      <ChatTyping props={props} participants={participants} />
      <ChatComposer
        options={props}
        state={state}
        messages={messages}
        participants={participants}
        currentUserId={currentUserId}
        isAssistantChat={isAssistantChat}
      />
      {isEmptyNode(props.disclaimer) ? null : (
        <div {...hooks.slot('disclaimer')}>{props.disclaimer}</div>
      )}
    </div>
  );
}
