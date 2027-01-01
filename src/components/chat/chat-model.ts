import { fitText } from '../../utils/fit-text.js';
import type {
  ChatMessageAuthor,
  ChatMessageOrigin,
  ChatMessageStatus,
  ChatReader,
} from '../chat-transcript/chat-transcript.js';
import { tokenTriggers } from '../message-composer/composer-message.js';
import { createFoldedTextFilter, foldMatchText } from '../text-match/match-ranges.js';
import type { ChatStatusLineActivity } from './chat-activity.js';
import type { ChatMessageData, ChatParticipant, ChatTextToken } from './chat-parts.js';
import { groupChatParts } from './chat-parts-grouping.js';
import { isAwaitingReader } from './chat-reply.js';

/** Participants by id. */
export type ChatParticipantIndex = ReadonlyMap<string, ChatParticipant>;

/** A message's text with its mentions and commands, as the composer edits it. */
export interface ChatMessageText {
  text: string;
  tokens: ChatTextToken[];
}

export function indexParticipants(participants: readonly ChatParticipant[]): ChatParticipantIndex {
  return new Map(participants.map((participant) => [participant.id, participant]));
}

/** Whether an assistant takes part, which makes the conversation an assistant chat. */
export function hasAssistant(participants: readonly ChatParticipant[]): boolean {
  return participants.some((participant) => participant.kind === 'assistant');
}

/**
 * A participant as a message's author: their identity and presence, without the participant's own
 * `kind`. An assistant gets a rounded avatar unless it names its own shape.
 */
export function toMessageAuthor(participant: ChatParticipant): ChatMessageAuthor {
  const { id: _id, kind, ...identity } = participant;
  return kind === 'assistant' ? { ...identity, shape: identity.shape ?? 'rounded' } : identity;
}

/** Who a message is from, relative to the reader. */
export function toMessageOrigin(
  message: ChatMessageData,
  currentUserId: string,
): ChatMessageOrigin {
  if (!message.authorId) return 'system';
  return message.authorId === currentUserId ? 'sent' : 'received';
}

/**
 * The status a message shows: a reply waiting for the reader's answer is not busy, so assistive
 * technology does not hide the card that asks.
 */
export function toDisplayStatus(message: ChatMessageData): ChatMessageStatus {
  const status = message.status ?? 'complete';
  return status === 'streaming' && message.parts.some(isAwaitingReader) ? 'complete' : status;
}

/** The text a message says as it was written: its text parts and its code, one block each. */
export function readMessageText(message: ChatMessageData): string {
  return message.parts
    .flatMap((part) => {
      if (part.type === 'text') return [part.text];
      return part.type === 'code' ? [part.code] : [];
    })
    .join('\n\n');
}

/** The longest excerpt of a quoted message, in characters. */
const excerptLength = 140;

/** The start of a text on one line, cut with an ellipsis when long, for a quote. */
export function toExcerpt(text: string): string {
  const line = text.replaceAll(/\s+/g, ' ').trim();
  return line.length > excerptLength ? `${fitText(line, excerptLength - 1).trimEnd()}…` : line;
}

/**
 * Tokens as a message shows them: the composer names a pill by its bare label (`Ana Lopez`), while
 * a message's token label is the pill's text, trigger included (`@Ana Lopez`). A reference has no
 * trigger.
 */
export function toDisplayTokens(tokens: readonly ChatTextToken[]): ChatTextToken[] {
  return tokens.map((token) => {
    const trigger = tokenTriggers[token.kind];
    return !trigger || token.bare || token.label.startsWith(trigger)
      ? token
      : { ...token, label: trigger + token.label };
  });
}

/** Tokens as the composer edits them, by their bare labels. */
export function toComposerTokens<T extends Pick<ChatTextToken, 'kind' | 'label' | 'bare'>>(
  tokens: readonly T[],
): T[] {
  return tokens.map((token) => {
    const trigger = tokenTriggers[token.kind];
    return trigger && !token.bare && token.label.startsWith(trigger)
      ? { ...token, label: token.label.slice(trigger.length) }
      : token;
  });
}

/** A message's first text part with its tokens, as the composer edits it. */
export function toMessageText(message: ChatMessageData): ChatMessageText {
  const part = message.parts.find((entry) => entry.type === 'text');
  return { text: part?.text ?? '', tokens: toComposerTokens(part?.tokens ?? []) };
}

const promptByParts = new WeakMap<ChatMessageData['parts'], ChatMessageText | null>();

/** The text and tokens of a prompt are the same while its message keeps these parts. */
function readPrompt(parts: ChatMessageData['parts']): ChatMessageText | null {
  const known = promptByParts.get(parts);
  if (known !== undefined) return known;
  let text = '';
  const tokens: ChatTextToken[] = [];
  for (const part of parts) {
    if (part.type !== 'text' || !part.text) continue;
    if (text) text += '\n\n';
    const offset = text.length;
    for (const token of toComposerTokens(part.tokens ?? [])) {
      tokens.push({ ...token, start: token.start + offset, end: token.end + offset });
    }
    text += part.text;
  }
  const prompt = text ? { text, tokens } : null;
  promptByParts.set(parts, prompt);
  return prompt;
}

/** Every message the reader wrote, oldest first, as the composer recalls it. */
export function listPrompts(
  messages: readonly ChatMessageData[],
  currentUserId: string,
): readonly ChatMessageText[] {
  const prompts: ChatMessageText[] = [];
  for (const message of messages) {
    if (message.authorId !== currentUserId || message.isDeleted) continue;
    const prompt = readPrompt(message.parts);
    if (prompt) prompts.push(prompt);
  }
  return prompts;
}

/** Whether the reader may edit or delete a message: their own, not deleted, with text. */
export function isOwnText(message: ChatMessageData, currentUserId: string): boolean {
  return (
    message.authorId === currentUserId &&
    !message.isDeleted &&
    message.parts.some((part) => part.type === 'text')
  );
}

/** The reader's last message they may edit, if any. */
export function findLastOwnText(
  messages: readonly ChatMessageData[],
  currentUserId: string,
): ChatMessageData | undefined {
  return messages.findLast((message) => isOwnText(message, currentUserId));
}

/**
 * The readers to show under each message: every participant but the reader whose read position is
 * that message, keyed by message id.
 */
export function listReaders(
  readPositions: Readonly<Record<string, string>> | undefined,
  participants: ChatParticipantIndex,
  currentUserId: string,
): ReadonlyMap<string, ChatReader[]> {
  const readers = new Map<string, ChatReader[]>();
  for (const [participantId, messageId] of Object.entries(readPositions ?? {})) {
    const participant = participants.get(participantId);
    if (!participant || participantId === currentUserId) continue;
    const { kind: _kind, status: _status, statusLabel: _label, ...person } = participant;
    readers.set(messageId, [...(readers.get(messageId) ?? []), person]);
  }
  return readers;
}

/** The names of the participants typing, the reader left out. */
export function listTypingNames(
  typingIds: readonly string[] | undefined,
  participants: ChatParticipantIndex,
  currentUserId: string,
): string[] {
  return (typingIds ?? []).flatMap((id) => {
    const participant = participants.get(id);
    return participant && id !== currentUserId ? [participant.name] : [];
  });
}

/**
 * Until what the thinking line of a reply that streams shows: its first `content`, its `text`, or
 * its `end`, writing alongside the text.
 */
export type ChatThinkingUntil = 'content' | 'text' | 'end';

/**
 * What the assistant does in a reply that streams, if its thinking line shows: `thinking` while
 * the reply shows nothing yet or says what it does, and, depending on `until`, while its latest
 * part is not text; `writing` while text streams in, until the `end`. Until its `content`, a
 * running group of steps at the reply's end says what it does itself, so no line repeats it, and
 * so does a running compaction; one that ended shows the line again until more comes.
 */
export function toThinkingActivity(
  message: ChatMessageData,
  until: ChatThinkingUntil,
): ChatStatusLineActivity | undefined {
  if (toDisplayStatus(message) !== 'streaming') return undefined;
  if (message.parts.length === 0) return 'thinking';
  const latest = message.parts.at(-1);
  // A running compaction says itself that it runs; once it ended, the assistant thinks on.
  if (latest?.type === 'compaction') return latest.status === 'running' ? undefined : 'thinking';
  if (until === 'content' && groupChatParts(message.parts).at(-1)?.kind === 'steps')
    return undefined;
  if (message.statusText) return 'thinking';
  if (until === 'content') return undefined;
  if (message.parts.at(-1)?.type !== 'text') return 'thinking';
  return until === 'end' ? 'writing' : undefined;
}

/**
 * What the assistant is doing in the reply that streams, if it says: the latest streaming message,
 * wherever it stands, so a message another participant or the host adds after it keeps the line.
 */
export function findStatusText(messages: readonly ChatMessageData[]): string | undefined {
  const streaming = messages.findLast((message) => message.status === 'streaming');
  return streaming?.statusText || undefined;
}

/**
 * Each message's text folded for search, kept by message: every message but the one streaming
 * keeps its identity between passes, so a pass folds only the messages that changed.
 */
const foldedTexts = new WeakMap<ChatMessageData, string>();

function readFoldedText(message: ChatMessageData): string {
  let folded = foldedTexts.get(message);
  if (folded === undefined) {
    folded = foldMatchText(readMessageText(message));
    foldedTexts.set(message, folded);
  }
  return folded;
}

/** The ids of the messages whose text holds every term of `query`, oldest first. */
export function findMessageMatches(messages: readonly ChatMessageData[], query: string): string[] {
  const matches = createFoldedTextFilter(query);
  if (!matches) return [];
  return messages.flatMap((message) =>
    !message.isDeleted && matches(readFoldedText(message)) ? [message.id] : [],
  );
}

/** The conversation and its reader, from which `listPrompts` lists the reader's prompts. */
interface PromptInput {
  messages: readonly ChatMessageData[];
  currentUserId: string;
}

/** Streaming a reply cannot add a reader prompt. Skip parsing and allocating the recall list. */
export function keepsPrompts(before: PromptInput, next: PromptInput) {
  if (
    before.currentUserId !== next.currentUserId ||
    before.messages.length !== next.messages.length
  )
    return false;
  if (before.messages === next.messages) return true;
  return before.messages.every((message, index) => {
    const other = next.messages[index];
    return (
      message === other ||
      (message.authorId !== next.currentUserId && other?.authorId !== next.currentUserId)
    );
  });
}
