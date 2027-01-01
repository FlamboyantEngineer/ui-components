// What the reader has seen of a conversation, and what arrived since (specs/CHAT.md, UIC-CHAT-46).
import type { ChatMessageData } from './chat-conversation.js';
import type { ChatPart } from './chat-part.js';

/**
 * How far the reader has seen a conversation: every message up to `messageId`, and of that one its
 * content (`hasContent`) and its first `toolCalls` tool calls. Plain data, so a host can store it.
 */
export interface ChatSeen {
  messageId: string;
  /** When that message was written, to place the position when the message is gone. */
  createdAt: string;
  /** Whether its content, anything besides tool calls and reasoning, had arrived. */
  hasContent: boolean;
  /** How many of its tool calls had arrived. */
  toolCalls: number;
}

/** What the reader has not seen: a new message, or a new tool call in a message. */
export type ChatUnseenKind = 'message' | 'tool-call';

/** One thing the reader has not seen. */
export interface ChatUnseenItem {
  kind: ChatUnseenKind;
  messageId: string;
  /** The tool call's id, for a `tool-call`. */
  toolCallId?: string | undefined;
  /** Who wrote the message. */
  authorId: string;
}

/** How many unseen things of each kind. */
export interface ChatUnseenCount {
  messages: number;
  toolCalls: number;
}

export interface ChatSeenOptions {
  /** The reader, whose own messages are never unseen. */
  currentUserId: string;
}

/** Whether a part is content a reader reads as the message, rather than its activity. */
function isContent(part: ChatPart): boolean {
  if (part.type === 'tool-call' || part.type === 'reasoning') return false;
  return part.type !== 'text' || part.text.trim() !== '';
}

/** A message's tool calls, in order. */
function listToolCalls(message: ChatMessageData) {
  return message.parts.filter((part) => part.type === 'tool-call');
}

/** What one message holds unseen, after `hasContent` and the first `toolCalls` tool calls. */
function listMessageUnseen(
  message: ChatMessageData,
  options: ChatSeenOptions,
  seen: { hasContent: boolean; toolCalls: number },
): ChatUnseenItem[] {
  // A system notice, the reader's own message and a deleted one hold nothing to see.
  const { authorId } = message;
  if (authorId === undefined || authorId === options.currentUserId || message.isDeleted) return [];
  const items: ChatUnseenItem[] = listToolCalls(message)
    .slice(seen.toolCalls)
    .map((part) => ({ kind: 'tool-call', messageId: message.id, toolCallId: part.id, authorId }));
  if (!seen.hasContent && message.parts.some(isContent))
    items.unshift({ kind: 'message', messageId: message.id, authorId });
  return items;
}

/**
 * How the times `a` and `b` compare as instants, so offsets and fractions of a second count; when
 * either does not read as a time, as text.
 */
function compareTimes(a: string, b: string): number {
  const first = Date.parse(a);
  const second = Date.parse(b);
  if (Number.isNaN(first) || Number.isNaN(second)) return a < b ? -1 : Number(a > b);
  return first - second;
}

const nothingSeen = { hasContent: false, toolCalls: 0 };

/**
 * Everything in `messages` (oldest first) the reader has not seen past `seen`, oldest first; with no
 * `seen`, everything. When the seen message is gone, what was written after it is unseen.
 */
export function listUnseenChatItems(
  messages: readonly ChatMessageData[],
  seen: ChatSeen | undefined,
  options: ChatSeenOptions,
): ChatUnseenItem[] {
  const index = seen ? messages.findIndex((message) => message.id === seen.messageId) : -1;
  return messages.flatMap((message, at) => {
    if (seen && index < 0) {
      return compareTimes(message.createdAt, seen.createdAt) > 0
        ? listMessageUnseen(message, options, nothingSeen)
        : [];
    }
    if (at < index) return [];
    return listMessageUnseen(message, options, at === index && seen ? seen : nothingSeen);
  });
}

/** How many of `items` are messages and how many tool calls. */
export function countChatItems(items: readonly ChatUnseenItem[]): ChatUnseenCount {
  const messages = items.filter((item) => item.kind === 'message').length;
  return { messages, toolCalls: items.length - messages };
}

/** How many messages and tool calls the reader has not seen. */
export function countUnseenChatItems(
  messages: readonly ChatMessageData[],
  seen: ChatSeen | undefined,
  options: ChatSeenOptions,
): ChatUnseenCount {
  return countChatItems(listUnseenChatItems(messages, seen, options));
}

/** The position after everything `message` holds now. */
function toSeen(message: ChatMessageData): ChatSeen {
  return {
    messageId: message.id,
    createdAt: message.createdAt,
    hasContent: message.parts.some(isContent),
    toolCalls: listToolCalls(message).length,
  };
}

/** Whether two positions are the same. */
export function isSameChatSeen(a: ChatSeen | undefined, b: ChatSeen | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.messageId === b.messageId &&
    a.createdAt === b.createdAt &&
    a.hasContent === b.hasContent &&
    a.toolCalls === b.toolCalls
  );
}

/**
 * The position once the reader has seen the message `throughId` with everything it holds now, and
 * every message before it. It never moves back: a `seen` further on, or the same message with more
 * seen, stays. Without `throughId` among the messages, `seen` stays.
 */
export function markChatSeen(
  messages: readonly ChatMessageData[],
  throughId: string,
  seen?: ChatSeen,
): ChatSeen | undefined {
  const index = messages.findIndex((message) => message.id === throughId);
  const message = messages[index];
  if (!message) return seen;
  const next = toSeen(message);
  if (!seen) return next;
  const seenIndex = messages.findIndex((entry) => entry.id === seen.messageId);
  const isBehind =
    seenIndex < 0 ? compareTimes(seen.createdAt, next.createdAt) <= 0 : seenIndex < index;
  if (isBehind) return next;
  if (seenIndex !== index) return seen;
  return {
    ...next,
    hasContent: next.hasContent || seen.hasContent,
    toolCalls: Math.max(next.toolCalls, seen.toolCalls),
  };
}

/** The position after every message there is: everything seen. */
export function markAllChatSeen(
  messages: readonly ChatMessageData[],
  seen?: ChatSeen,
): ChatSeen | undefined {
  const last = messages.at(-1);
  return last ? markChatSeen(messages, last.id, seen) : seen;
}
