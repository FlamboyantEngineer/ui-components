'use client';

import { memo, type ReactNode, useMemo, useRef } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { chatMessageStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import {
  ChatSequenceTranscript,
  type ChatTranscriptProps,
  type ChatTranscriptScrollMode,
  ChatTypingIndicator,
} from '../chat-transcript/chat-transcript.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import { ChatHeader } from './chat-header.js';
import { ChatHeaderButtons, type HeaderButtonOptions } from './chat-header-buttons.js';
import { chatHooks as hooks } from './chat-hooks.js';
import type { ChatConversation } from './chat-list-row.js';
import { type ChatMessageDisplayOptions, useMessageDisplay } from './chat-message-display.js';
import {
  type ChatParticipantIndex,
  findStatusText,
  indexParticipants,
  listTypingNames,
} from './chat-model.js';
import type { ChatMessageData, ChatParticipant } from './chat-parts.js';
import { type ChatPreset, useChatPreset } from './chat-preset.js';
import {
  ChatSearchBar,
  ChatSearchToggle,
  type SearchToggle,
  useChatSearch,
} from './chat-search.js';
import type { ChatSeen } from './chat-seen.js';
import { ChatVoiceBar } from './chat-voice-bar.js';
import { ChatVoiceTurns } from './chat-voice-meter.js';
import { type ChatVoiceView, isVoiceActive } from './chat-voice-model.js';
import { ConversationComposer } from './conversation-composer.js';
import { useSeenTracking } from './use-chat-seen.js';
import { useSequence } from './use-chat-sequence.js';
import { type ChatState, useChatState } from './use-chat-state.js';
import { type ChatMessageOptions, useMessageContext } from './use-message-context.js';
import { RetainedStateContext, useRetainedStateScope } from './use-retained-state.js';

export type { ChatComposerConfig } from './chat-composer.js';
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
      | 'isLoadingInitial'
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
  /**
   * Shows the assistant's updates between its steps (text parts with `isUpdate`). Defaults to
   * `true`; with `false` the chat draws none, and Copy, quotes, the search, the thinking line and
   * the caret skip them, while `messages` keep them in their place.
   */
  showUpdates?: boolean | undefined;
  /** Replaces transient state even when a new history reuses the conversation and message IDs. */
  sessionKey?: string | undefined;
  /** Restrict Retry to failed messages the host can retry now. */
  canRetry?: ((message: ChatMessageData) => boolean) | undefined;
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
  /**
   * How far the reader has seen the conversation, from `useChatSeen` or the host's own store; with
   * `onSeenChange`, the chat moves it on as messages and tool calls come into view while the chat
   * shows (UIC-CHAT-46).
   */
  seen?: ChatSeen | undefined;
  /** Called with the new position as the reader sees more, for a tab's badge or a notification. */
  onSeenChange?: ((seen: ChatSeen) => void) | undefined;
  /** The participants typing now. */
  typingIds?: readonly string[] | undefined;
  /** The conversation's name; shows the header. */
  title?: string | undefined;
  /** Controls at the end of the header, such as the conversation's commands; shows the header. */
  headerActions?: ReactNode;
  /** Shows participant avatars in the header, independently of message avatars. Defaults to `true`, and to `false` under the `assistant` preset. */
  showHeaderIdentity?: boolean | undefined;
  /** Offers the search within the conversation in the header; shows the header. */
  showSearch?: boolean | undefined;
  /**
   * Shows an AI settings button (the `settings` glyph) in the header, after the search, and adds
   * the composer's `/settings` command, which runs it too; shows the header.
   */
  onOpenSettings?: (() => void) | undefined;
  /**
   * Shows a history button (the `history` glyph) in the header, after AI settings; shows the
   * header. With `historyMenu` it is called as the built-in menu opens.
   */
  onOpenHistory?: (() => void) | undefined;
  /**
   * Recent conversations, in display order: shows the history button, which opens a searchable
   * menu of their titles and ages, the current `conversationId` selected; shows the header.
   * Separate from the composer's prompt history.
   */
  historyMenu?: readonly ChatConversation[] | undefined;
  /** Called with the id of the conversation picked in the `historyMenu`, for the host to open it. */
  onHistorySelect?: ((conversationId: string) => void) | undefined;
  /** Shows a New chat button (the `chat-bubble-left-plus` glyph) at the header's end; shows the header. */
  onNewChat?: (() => void) | undefined;
  /**
   * A short note under the composer that stays with the conversation, such as how far to trust an
   * assistant's answers. The caller writes and translates it; without it nothing is drawn.
   */
  disclaimer?: ReactNode;
  /**
   * Live voice beside the text chat (UIC-CHAT-VOICE-4.1): the start button before the send button,
   * the bar of the session over the composer and the turns being spoken under the messages. Without
   * it the chat is as it was. A chat controller with a `voice` handler gives it in its props.
   */
  voice?: ChatVoiceView | undefined;
}

interface ChatModel {
  props: ChatProps;
  participants: ChatParticipantIndex;
}

/** Who is typing, below the transcript. */
function ChatTyping({ props, participants }: ChatModel) {
  return (
    <ChatTypingIndicator
      className={hooks.slotClass('typing')}
      names={listTypingNames(props.typingIds, participants, props.currentUserId)}
    />
  );
}

interface ConversationHeaderProps
  extends
    HeaderButtonOptions,
    Pick<
      ChatProps,
      'title' | 'participants' | 'currentUserId' | 'headerActions' | 'showHeaderIdentity'
    > {
  status: string | undefined;
  /** The search's button; undefined without a search. */
  searchToggle: SearchToggle | undefined;
}

/** The header, which draws again only as what it shows changes, not with each streamed token. */
const ConversationHeader = /* @__PURE__ */ memo(function ConversationHeader({
  title = '',
  participants,
  currentUserId,
  headerActions,
  showHeaderIdentity,
  status,
  searchToggle,
  ...buttons
}: ConversationHeaderProps) {
  const headerRef = useRef<HTMLDivElement>(null);
  return (
    <ChatHeader
      ref={headerRef}
      title={title}
      participants={participants.filter((participant) => participant.id !== currentUserId)}
      showIdentity={showHeaderIdentity}
      status={status}
      actions={
        <>
          {headerActions}
          {searchToggle ? <ChatSearchToggle toggle={searchToggle} /> : null}
          <ChatHeaderButtons {...buttons} headerRef={headerRef} />
        </>
      }
    />
  );
});

/** The header with its status, where typing participants go before the assistant's activity. */
function StatusHeader({
  props,
  participants,
  searchToggle,
}: ChatModel & { searchToggle: SearchToggle }) {
  const strings = useText(chatMessageStrings);
  const typing = listTypingNames(props.typingIds, participants, props.currentUserId);
  return (
    <ConversationHeader
      title={props.title}
      participants={props.participants}
      currentUserId={props.currentUserId}
      headerActions={props.headerActions}
      showHeaderIdentity={props.showHeaderIdentity}
      status={typing.length > 0 ? strings.chatTyping(typing) : findStatusText(props.messages)}
      searchToggle={props.showSearch ? searchToggle : undefined}
      onOpenSettings={props.onOpenSettings}
      onOpenHistory={props.onOpenHistory}
      onNewChat={props.onNewChat}
      historyMenu={props.historyMenu}
      onHistorySelect={props.onHistorySelect}
      conversationId={props.conversationId}
      getNow={props.getNow}
    />
  );
}

/** Whether anything puts the header up: a title, the host's controls or one of the header's buttons. */
function hasHeader(props: ChatProps): boolean {
  const { title, headerActions, showSearch, onOpenSettings, onOpenHistory, onNewChat } = props;
  return Boolean(
    title ||
    headerActions ||
    showSearch ||
    onOpenSettings ||
    onOpenHistory ||
    props.historyMenu ||
    onNewChat,
  );
}

/** A conversation from host-supplied messages and actions or a controller’s props. */
export function Chat(props: ChatProps) {
  return <ChatSession key={props.sessionKey} {...props} />;
}

/** A voice session is on with its speaker unmuted: the reader hears the assistant's turns. */
function isVoiceHeard(voice: ChatVoiceView | undefined): boolean {
  return voice !== undefined && isVoiceActive(voice.status.state) && !voice.status.isSpeakerMuted;
}

/** The turns being spoken and the voice bar, between the messages and the composer. */
function ChatVoiceParts({ props, state }: { props: ChatProps; state: ChatState }) {
  const { voice } = props;
  if (!voice) return null;
  return (
    <>
      <ChatVoiceTurns turns={voice.turns} className={hooks.slotClass('voice-turns')} />
      <ChatVoiceBar
        voice={voice}
        isDisabled={props.composer?.isDisabled}
        onFocusGone={() => state.composerRef.current?.focus()}
        className={hooks.slotClass('voice-bar')}
      />
    </>
  );
}

function ChatSession(input: ChatProps) {
  const { props, isAssistantChat } = useChatPreset(input);
  const { ref } = props;
  const { participants: list, className, id } = props;
  const participants = useMemo(() => indexParticipants(list), [list]);
  const state = useChatState(props.conversationId);
  const retained = useRetainedStateScope(props.conversationId);
  const search = useChatSearch(props);
  const context = useMessageContext(props, state, {
    participants,
    isAssistantChat,
    isVoiceHeard: isVoiceHeard(props.voice),
  });
  const display = useMessageDisplay(props);
  const { sequence, renderItem, byId } = useSequence({ props, context, display }, state.expanded);
  const showHeader = hasHeader(props);
  const onViewChange = useSeenTracking(props);
  const {
    'aria-label': ariaLabel,
    'aria-labelledby': labelledBy,
    'aria-describedby': describedBy,
    'aria-details': details,
  } = props;
  return (
    <div ref={ref} id={id} {...hooks.root({ className, props })}>
      {showHeader ? (
        <StatusHeader props={props} participants={participants} searchToggle={search.toggle} />
      ) : null}
      <ChatSearchBar search={search} />
      <RetainedStateContext value={retained}>
        <TextMatchProvider query={search.query} ignoreAccents>
          <ChatSequenceTranscript
            sequence={sequence}
            renderItem={renderItem}
            isLoadingInitial={props.isLoadingInitial}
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
            isReplying={props.composer?.isPending}
            onEscape={props.composer ? () => state.composerRef.current?.focus() : undefined}
            onLoadOlder={props.onLoadOlder}
            hasOlder={props.hasOlder}
            isLoadingOlder={props.isLoadingOlder}
            highlightedMessageId={search.highlightedId ?? state.jumpedId}
            firstUnreadId={props.firstUnreadId}
            onRead={props.onRead}
            onViewChange={onViewChange}
            virtualized={props.virtualized ?? true}
          />
        </TextMatchProvider>
      </RetainedStateContext>
      <ChatTyping props={props} participants={participants} />
      <ChatVoiceParts props={props} state={state} />
      <ConversationComposer
        props={props}
        state={state}
        participants={participants}
        isAssistantChat={isAssistantChat}
        byId={byId}
      />
      {isEmptyNode(props.disclaimer) ? null : (
        <div {...hooks.slot('disclaimer')}>{props.disclaimer}</div>
      )}
    </div>
  );
}
