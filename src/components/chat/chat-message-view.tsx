'use client';

import { memo, type ReactNode } from 'react';
import { useText } from '../../core/provider.js';
import {
  chatMessageStrings,
  chatToolStrings,
  commonStrings,
  contentStrings,
} from '../../core/strings/index.js';
import {
  ChatMessage,
  type ChatMessageGroupPosition,
  type ChatMessageOrigin,
  type ChatQuoteData,
  type ChatReader,
  ChatReadReceipts,
} from '../chat-transcript/chat-transcript.js';
import { ReactionBar } from '../reaction-bar/reaction-bar.js';
import { ChatStatusLine } from './chat-activity.js';
import { type ChatCommandContext, toMessageCommands } from './chat-commands.js';
import type { ChatParticipant } from './chat-conversation.js';
import { chatHooks as hooks } from './chat-hooks.js';
import { ChatMessageActionsMenu, type ChatMessageMenuIcons } from './chat-message-actions.js';
import {
  type ChatMessageDisplayOptions,
  showsStreamingCaret,
  toMessageLook,
  toTimePlacement,
} from './chat-message-display.js';
import { readMessageExcerpt, readMessageWords } from './chat-message-words.js';
import {
  type ChatThinkingUntil,
  toDisplayStatus,
  toMessageAuthor,
  toMessageOrigin,
  toThinkingActivity,
} from './chat-model.js';
import {
  type ChatMessageData,
  ChatParts,
  type ChatPartsExpansion,
  type ChatPartsProps,
} from './chat-parts.js';
import { toReactionEntries } from './chat-reactions.js';
import { isAwaitingReader } from './chat-reply.js';

/** The `ChatParts` options a chat passes to every message unchanged. */
export type ChatPartOptions = Pick<
  ChatPartsProps,
  | 'textFormat'
  | 'math'
  | 'renderMath'
  | 'images'
  | 'webLinks'
  | 'linkSchemes'
  | 'expandsActivity'
  | 'toolGlyphs'
  | 'animatedToolGlyphs'
  | 'onApprove'
  | 'onDeny'
  | 'onAlwaysAllow'
  | 'onAnswerQuestion'
  | 'onDismissQuestion'
  | 'questionAnsweredMark'
  | 'onApplyCode'
>;

/** Render inputs participate in memoization independently of event callbacks. */
export interface ChatRenderOptions extends Pick<
  ChatPartsProps,
  'toolRenderers' | 'toolGroupLabels' | 'renderPart' | 'getReference'
> {
  getNow: (() => Date) | undefined;
}

/** What every message of a chat shares; it keeps its identity while the chat's options do. */
export interface ChatMessageContext extends ChatCommandContext {
  /** The conversation shown; its parts start afresh when it changes. */
  conversationId: string | undefined;
  parts: ChatPartOptions;
  /** People's messages keep the line breaks they typed (UIC-CHAT-1.14). */
  writtenLineBreaks: boolean;
  onRetry: ((messageId: string) => void) | undefined;
  messageMenuIcons: ChatMessageMenuIcons | undefined;
  thinkingText: string | undefined;
  thinkingIcon: ReactNode;
  thinkingUntil: ChatThinkingUntil;
  onQuotePress: (messageId: string) => void;
  onExpandedPartsChange: (messageId: string, expanded: ChatPartsExpansion) => void;
  /** A voice session is on with its speaker unmuted: the reader hears the assistant's spoken turns. */
  isVoiceHeard: boolean;
}

interface ChatMessageViewProps {
  message: ChatMessageData;
  canRetry: boolean;
  groupPosition: ChatMessageGroupPosition;
  /** The message this one replies to, when it is loaded. */
  quoted: ChatMessageData | undefined;
  /** The participants who read up to this message. */
  readers: readonly ChatReader[] | undefined;
  /** The reader's open and closed choices of the message's parts. */
  expandedParts: ChatPartsExpansion | undefined;
  context: ChatMessageContext;
  rendering: ChatRenderOptions;
  /** Whether the message shows its author's avatar and name, its time and its background. */
  display: ChatMessageDisplayOptions;
}

/** The quote of the message replied to: its author and the start of its text. */
function useQuote(
  quoted: ChatMessageData | undefined,
  context: ChatMessageContext,
): ChatQuoteData | undefined {
  const strings = useText(chatMessageStrings, commonStrings, contentStrings);
  if (!quoted) return undefined;
  const author = context.participants.get(quoted.authorId ?? '');
  const excerpt = quoted.isDeleted
    ? strings.chatMessageDeleted
    : readMessageExcerpt(quoted, context.parts.textFormat, (names) =>
        strings.itemList(names, 'unit'),
      );
  return { authorName: author?.name ?? '', excerpt, messageId: quoted.id };
}

/**
 * The reactions, from the reader, other people and assistants, named by participant; the reader
 * toggles them in chats between people.
 */
/**
 * Whether the message was edited, deleted, sent into a running reply (a steer) or said in a voice
 * session. A spoken message arrives quietly when the reader said it, or heard it while the session
 * is on with its speaker unmuted (UIC-CHAT-VOICE-4.3).
 */
function toMessageMarks(
  { isEdited, isDeleted, isSteer, isSpoken }: ChatMessageData,
  origin: ChatMessageOrigin,
  isVoiceHeard: boolean,
) {
  const isQuiet = Boolean(isSpoken) && (origin === 'sent' || isVoiceHeard);
  return { isEdited, isDeleted, isSteer, isSpoken, isQuiet };
}

function MessageReactions({ message, context }: Pick<ChatMessageViewProps, 'message' | 'context'>) {
  const { react } = context.handlers;
  const canReact = react !== undefined && !context.isAssistantChat;
  return (
    <ReactionBar
      {...context.emoji}
      reactions={toReactionEntries(message.reactions ?? [], context)}
      onToggle={canReact ? (emoji, isReacted) => react(message.id, emoji, isReacted) : undefined}
    />
  );
}

/** What the assistant is thinking or doing in its reply that streams, while it does. */
function ThinkingLine({ message, context }: Pick<ChatMessageViewProps, 'message' | 'context'>) {
  const activity = toThinkingActivity(message, context.thinkingUntil);
  if (!activity) return null;
  return (
    <ChatStatusLine
      className={hooks.slotClass('status')}
      text={message.statusText || context.thinkingText}
      icon={context.thinkingIcon}
      activity={activity}
    />
  );
}

function useAnnouncement(message: ChatMessageData, { parts }: ChatMessageContext) {
  const strings = useText(chatToolStrings);
  const pending = message.parts.find(isAwaitingReader);
  if (pending?.type === 'tool-call')
    return strings.toolCallApprovalPrompt(pending.label ?? pending.name);
  // A pending question has its own live announcement.
  if (pending?.type === 'question') return undefined;
  if (message.status === 'streaming' || message.isDeleted) return undefined;
  return message.parts.some((part) => part.type === 'tool-call' || part.type === 'question')
    ? readMessageWords(message, parts.textFormat) || undefined
    : undefined;
}

/**
 * One message of a chat: its author, time, status, delivery and quote, its parts, reactions and
 * readers, and the commands the chat offers for it in an action bar and a context menu.
 */
/** Whether a message draws the line breaks its author typed: a person's, with `writtenLineBreaks`. */
function keepsTypedLines(
  message: ChatMessageData,
  participant: ChatParticipant | undefined,
  context: ChatMessageContext,
): boolean {
  return (
    context.writtenLineBreaks &&
    (message.authorId === context.currentUserId || participant?.kind === 'person')
  );
}

export const ChatMessageView = /* @__PURE__ */ memo(function ChatMessageView({
  message,
  canRetry,
  groupPosition,
  quoted,
  readers,
  expandedParts,
  context,
  rendering,
  display,
}: ChatMessageViewProps) {
  const { getNow, toolRenderers, toolGroupLabels, renderPart, getReference } = rendering;
  const participant = context.participants.get(message.authorId ?? '');
  const quote = useQuote(quoted, context);
  const { onRetry } = context;
  const summary = useAnnouncement(message, context);
  const id = message.id;
  const origin = toMessageOrigin(message, context.currentUserId);
  return (
    <ChatMessageActionsMenu
      {...toMessageCommands(message, context)}
      menuIcons={context.messageMenuIcons}
    >
      {(actions) => (
        <ChatMessage
          origin={origin}
          author={participant ? toMessageAuthor(participant) : undefined}
          showAvatar={display.showAvatars}
          showAuthorName={display.showAuthorNames}
          timePlacement={toTimePlacement(message, display, groupPosition)}
          collapseFooterTime={display.collapseFooterTime}
          streamingCaret={showsStreamingCaret(
            message,
            display,
            participant?.kind === 'assistant' &&
              toThinkingActivity(message, context.thinkingUntil) !== undefined,
          )}
          {...toMessageLook(origin, display)}
          time={message.createdAt}
          getNow={getNow}
          status={message.status}
          isAwaitingResponse={
            message.status === 'streaming' && toDisplayStatus(message) === 'complete'
          }
          summary={summary}
          groupPosition={groupPosition}
          delivery={message.delivery}
          deliveryPresentation={display.deliveryPresentation}
          error={message.error}
          onRetry={onRetry && canRetry ? () => onRetry(id) : undefined}
          {...toMessageMarks(message, origin, context.isVoiceHeard)}
          quote={quote}
          onQuotePress={context.onQuotePress}
          reactions={
            message.reactions?.length ? (
              <MessageReactions message={message} context={context} />
            ) : undefined
          }
          readers={readers?.length ? <ChatReadReceipts readers={readers} /> : undefined}
          actions={actions}
        >
          <ChatParts
            // A card's drafts and requests belong to one conversation, even where ids repeat.
            key={context.conversationId}
            {...context.parts}
            {...{ toolRenderers, toolGroupLabels, renderPart, getReference }}
            parts={message.parts}
            lineBreaks={keepsTypedLines(message, participant, context)}
            messageId={id}
            isStreaming={message.status === 'streaming'}
            expandedParts={expandedParts}
            onExpandedPartsChange={(expanded) => context.onExpandedPartsChange(id, expanded)}
          />
          {participant?.kind === 'assistant' ? (
            <ThinkingLine message={message} context={context} />
          ) : null}
        </ChatMessage>
      )}
    </ChatMessageActionsMenu>
  );
});
