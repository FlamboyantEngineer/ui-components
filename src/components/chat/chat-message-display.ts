'use client';

import { useShallowStable } from '../../utils/use-shallow-stable.js';
import type {
  ChatMessageGroupPosition,
  ChatMessageOrigin,
  ChatMessageTimePlacement,
  ChatMessageVariant,
} from '../chat-transcript/chat-transcript.js';
import type { ChatMessageData } from './chat-parts.js';

/** How a chat draws its messages: with or without avatars, author names, times and backgrounds. */
export interface ChatMessageDisplayOptions {
  /** Shows each author's avatar at the start of their messages. Defaults to `true`. */
  showAvatars?: boolean | undefined;
  /** Shows each author's name at the start of their messages. Defaults to `true`. */
  showAuthorNames?: boolean | undefined;
  /**
   * Where each message shows its time: in the `footer` under the message (the default), whose line
   * the reference stylesheet keeps and fills on hover and focus, so showing it moves nothing; in the
   * `header`; in a `tooltip` while the message is hovered or holds focus; or `none`.
   */
  timePlacement?: ChatMessageTimePlacement | undefined;
  /**
   * Shows the time on every message. Defaults to `false`: only the last message of a group (one
   * author's messages, each within `groupGap` of the one before) shows it.
   */
  showsEveryTime?: boolean | undefined;
  /**
   * Where a message without written text shows its time, with the same choices: tool calls,
   * reasoning, plans, sources, files, custom parts or a reply that has written nothing yet.
   * Defaults to `timePlacement`.
   */
  activityTimePlacement?: ChatMessageTimePlacement | undefined;
  /**
   * Gives a time in the footer, alone there, no room until the message is hovered or holds focus.
   * Defaults to `false`, the time's line always kept.
   */
  collapseFooterTime?: boolean | undefined;
  /**
   * Shows a caret after an assistant's reply while its text streams in: only once the reply's
   * latest part is text with words and no thinking or status line shows. Defaults to `false`.
   */
  streamingCaret?: boolean | undefined;
  /** Draws the reader's own messages in a `bubble` (the default) or `plain`. */
  sentVariant?: ChatMessageVariant | undefined;
  /** Draws everyone else's messages, an assistant's too, in a `bubble` (the default) or `plain`. */
  receivedVariant?: ChatMessageVariant | undefined;
  /** `fade` dims sending messages instead of drawing their Sending label. Defaults to `label`. */
  deliveryPresentation?: 'label' | 'fade' | undefined;
}

/** The display options, kept while they stay the same, so unchanged messages do not render again. */
export function useMessageDisplay({
  showAvatars,
  showAuthorNames,
  timePlacement,
  showsEveryTime,
  activityTimePlacement,
  collapseFooterTime,
  streamingCaret,
  sentVariant,
  receivedVariant,
  deliveryPresentation,
}: ChatMessageDisplayOptions): ChatMessageDisplayOptions {
  return useShallowStable({
    showAvatars,
    showAuthorNames,
    timePlacement,
    showsEveryTime,
    activityTimePlacement,
    collapseFooterTime,
    streamingCaret,
    sentVariant,
    receivedVariant,
    deliveryPresentation,
  });
}

/** Whether `message` shows written text: a text part with words, or the deleted marker. */
function isWritten(message: ChatMessageData): boolean {
  return (
    Boolean(message.isDeleted) ||
    message.parts.some((part) => part.type === 'text' && part.text.trim() !== '')
  );
}

/**
 * Where `message` shows its time: nowhere before the end of its group unless every time shows, a
 * message without written text by its own setting, and otherwise in the footer by default.
 */
export function toTimePlacement(
  message: ChatMessageData,
  display: ChatMessageDisplayOptions,
  groupPosition: ChatMessageGroupPosition = 'single',
): ChatMessageTimePlacement {
  const endsGroup = groupPosition === 'single' || groupPosition === 'last';
  if (!endsGroup && !display.showsEveryTime) return 'none';
  const placement = isWritten(message)
    ? display.timePlacement
    : (display.activityTimePlacement ?? display.timePlacement);
  return placement ?? 'footer';
}

/**
 * Whether `message` shows the streaming caret: the chat asks for it, and text is what streams in
 * now, its latest part text with words, while no thinking or status line shows.
 */
export function showsStreamingCaret(
  message: ChatMessageData,
  display: ChatMessageDisplayOptions,
  hasThinkingLine: boolean,
): boolean {
  if (!display.streamingCaret || hasThinkingLine || message.statusText) return false;
  const last = message.parts.at(-1);
  return last?.type === 'text' && last.text.trim() !== '';
}

/** The variant of a message from `origin`; a notice keeps the default. */
export function toMessageVariant(
  origin: ChatMessageOrigin,
  display: ChatMessageDisplayOptions,
): ChatMessageVariant | undefined {
  if (origin === 'sent') return display.sentVariant;
  return origin === 'received' ? display.receivedVariant : undefined;
}
