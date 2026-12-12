import type { EmojiPickerProps } from '../emoji-picker/emoji-picker.js';
import type { ChatFeedback, ChatMessageCommandProps } from './chat-message-actions.js';
import { type ChatParticipantIndex, isOwnText, readMessageText } from './chat-model.js';
import type { ChatMessageData } from './chat-parts.js';
import { isReaderReaction } from './chat-reactions.js';

/**
 * The message commands a chat offers, each bound to a message id and present only when the chat
 * has the callback behind it. Their identities stay the same while that presence does.
 */
export interface ChatCommandHandlers {
  copy?: ((messageId: string) => void) | undefined;
  feedback?: ((messageId: string, feedback: ChatFeedback) => void) | undefined;
  reply?: ((messageId: string) => void) | undefined;
  react?: ((messageId: string, emoji: string, isReacted: boolean) => void) | undefined;
  edit?: ((messageId: string) => void) | undefined;
  delete?: ((messageId: string) => void) | undefined;
}

/** The host's custom emoji, recent emoji and emoji loader, for the reactions and their pickers. */
export type ChatEmojiOptions = Pick<
  EmojiPickerProps,
  'customEmoji' | 'recentEmoji' | 'onRecentEmojiChange' | 'loadEmoji'
>;

/** What the commands of a message depend on besides the message. */
export interface ChatCommandContext {
  handlers: ChatCommandHandlers;
  allowsCopy?: boolean | undefined;
  currentUserId: string;
  isAssistantChat: boolean;
  participants: ChatParticipantIndex;
  feedbackReasons: readonly string[] | undefined;
  /** The emoji the reactions draw and React's picker offers. */
  emoji: ChatEmojiOptions;
}

/** Whether the reader already reacts to the message with `emoji`. */
function isReactedWith(message: ChatMessageData, emoji: string, currentUserId: string): boolean {
  return Boolean(
    message.reactions?.some(
      (entry) => entry.emoji === emoji && isReaderReaction(entry, currentUserId),
    ),
  );
}

/** Copy, once the message has text and has finished, and the ratings of an assistant's reply. */
function toReplyCommands(
  message: ChatMessageData,
  context: ChatCommandContext,
): ChatMessageCommandProps {
  const { copy, feedback } = context.handlers;
  const id = message.id;
  if ((message.status ?? 'complete') !== 'complete') return {};
  const text = readMessageText(message);
  const isAssistant = context.participants.get(message.authorId ?? '')?.kind === 'assistant';
  const commands: ChatMessageCommandProps = {};
  if ((context.allowsCopy ?? copy !== undefined) && text) {
    commands.copyText = text;
    if (copy) commands.onCopy = () => copy(id);
  }
  if (feedback !== undefined && isAssistant) {
    commands.feedback = message.feedback;
    commands.feedbackReasons = context.feedbackReasons;
    commands.onFeedback = (rating: ChatFeedback) => feedback(id, rating);
  }
  return commands;
}

/** Reply and React on any message, Edit and Delete on the reader's own: in chats between people. */
function toPeopleCommands(
  message: ChatMessageData,
  context: ChatCommandContext,
): ChatMessageCommandProps {
  const { reply, react, edit, delete: remove } = context.handlers;
  const id = message.id;
  const isOwn = message.authorId === context.currentUserId;
  const commands: ChatMessageCommandProps = {};
  if (reply) commands.onReply = () => reply(id);
  if (react) {
    commands.onReact = (emoji: string) =>
      react(id, emoji, !isReactedWith(message, emoji, context.currentUserId));
    Object.assign(commands, context.emoji);
  }
  if (edit !== undefined && isOwnText(message, context.currentUserId)) {
    commands.onEdit = () => edit(id);
  }
  if (remove && isOwn) commands.onDelete = () => remove(id);
  return commands;
}

/** Reply, quoting a finished message that has text: in chats with an assistant. */
function toQuoteCommands(
  message: ChatMessageData,
  context: ChatCommandContext,
): ChatMessageCommandProps {
  const { reply } = context.handlers;
  const isFinished = (message.status ?? 'complete') === 'complete';
  if (!reply || !isFinished || !readMessageText(message)) return {};
  return { onReply: () => reply(message.id) };
}

/**
 * The commands a message offers: none for a deleted message or a notice; Copy and the ratings once
 * a reply has finished; in chats without an assistant, Reply, React, and Edit and Delete on the
 * reader's own messages; and in chats with one, Reply on finished messages that have text.
 */
export function toMessageCommands(
  message: ChatMessageData,
  context: ChatCommandContext,
): ChatMessageCommandProps {
  if (message.isDeleted || !message.authorId) return {};
  return {
    ...toReplyCommands(message, context),
    ...(context.isAssistantChat
      ? toQuoteCommands(message, context)
      : toPeopleCommands(message, context)),
  };
}
