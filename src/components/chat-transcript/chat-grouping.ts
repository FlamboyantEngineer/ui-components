import { parseIsoDateTime, toCalendarDate } from '../../primitives/index.js';
import type { ChatMessageDelivery, ChatMessageGroupPosition } from './chat-message.js';

/** The fields of a message that decide where it groups. */
export interface ChatGroupableMessage {
  id: string;
  /** Who wrote it; a message without an author never groups. */
  authorId?: string | undefined;
  /** When it was written: an ISO 8601 date and time, with an offset or read as local time. */
  createdAt: string;
  /** A system notice, which never groups. */
  isSystem?: boolean | undefined;
  /** A failed send never groups. */
  delivery?: ChatMessageDelivery | undefined;
}

export interface GroupChatMessagesOptions {
  /** The first message the reader has not seen; the unread divider goes before it. */
  firstUnreadId?: string | undefined;
  /** The longest pause between two messages of one group, in milliseconds. Defaults to 5 minutes. */
  maxGap?: number | undefined;
  /**
   * The IANA time zone whose days the date separators follow: the reader's, from `useTimeZone`, so a
   * server render and its hydration agree.
   */
  timeZone: string;
}

/**
 * One entry of a conversation to render, in order: a date separator for a day (`YYYY-MM-DD`), the
 * unread divider, or a message with its group position. `key` is stable across renders.
 */
export type ChatSequenceItem<M extends ChatGroupableMessage> =
  | { kind: 'date'; key: string; date: string }
  | { kind: 'unread'; key: string }
  | { kind: 'message'; key: string; message: M; groupPosition: ChatMessageGroupPosition };

interface Moment {
  instant: number;
  day: string;
}

interface MessageMoment {
  createdAt: string;
  timeZone: string;
  moment: Moment | null;
}

interface Placed<M extends ChatGroupableMessage> {
  message: M;
  moment: Moment | null;
  /** Whether it continues the group of the message just before it. */
  joins: boolean;
}

const defaultMaxGap = 5 * 60 * 1000;

/** The most moments kept between groupings before the cache starts over. */
const momentCacheSize = 10_000;

/**
 * Moments by time zone and text. A conversation groups again on every streamed chunk, and
 * reading a date is most of what grouping costs.
 */
const moments = new Map<string, Moment | null>();

/** Reuses timestamps for live message objects even when the text cache fills during a long history. */
const messageMoments = new WeakMap<ChatGroupableMessage, MessageMoment>();

/** The instant of a date and time and its calendar day in `timeZone`; `null` when unreadable. */
function readMoment(text: string, timeZone: string): Moment | null {
  const key = `${timeZone} ${text}`;
  const cached = moments.get(key);
  if (cached !== undefined) return cached;
  const dateTime = parseIsoDateTime(text, timeZone);
  const moment =
    dateTime && 'timeZone' in dateTime
      ? { instant: dateTime.toDate().getTime(), day: toCalendarDate(dateTime).toString() }
      : null;
  if (moments.size >= momentCacheSize) moments.clear();
  moments.set(key, moment);
  return moment;
}

function readMessageMoment(message: ChatGroupableMessage, timeZone: string): Moment | null {
  const { createdAt } = message;
  const cached = messageMoments.get(message);
  if (cached?.createdAt === createdAt && cached.timeZone === timeZone) return cached.moment;
  const moment = readMoment(createdAt, timeZone);
  messageMoments.set(message, { createdAt, timeZone, moment });
  return moment;
}

function isGroupable(message: ChatGroupableMessage): boolean {
  return Boolean(message.authorId) && !message.isSystem && message.delivery !== 'failed';
}

/** Whether `current` continues the group of `previous`, with nothing between them. */
function canJoin<M extends ChatGroupableMessage>(
  previous: Placed<M> | null,
  current: Omit<Placed<M>, 'joins'>,
  maxGap: number,
): boolean {
  if (!previous?.moment || !current.moment) return false;
  if (!isGroupable(previous.message) || !isGroupable(current.message)) return false;
  if (previous.message.authorId !== current.message.authorId) return false;
  return Math.abs(current.moment.instant - previous.moment.instant) <= maxGap;
}

function positionOf(joinsPrevious: boolean, joinsNext: boolean): ChatMessageGroupPosition {
  if (joinsPrevious) return joinsNext ? 'middle' : 'last';
  return joinsNext ? 'first' : 'single';
}

/** Lays out the messages with date separators and the unread divider, each one breaking groups. */
function placeMessages<M extends ChatGroupableMessage>(
  messages: readonly M[],
  options: GroupChatMessagesOptions,
) {
  const { timeZone } = options;
  const maxGap = options.maxGap ?? defaultMaxGap;
  const entries: Array<Placed<M> | { kind: 'date'; date: string } | { kind: 'unread' }> = [];
  const usedKeys = new Set<string>();
  let previous: Placed<M> | null = null;
  let day: string | null = null;
  for (const message of messages) {
    usedKeys.add(message.id);
    const moment = readMessageMoment(message, timeZone);
    if (moment && moment.day !== day) {
      entries.push({ kind: 'date', date: moment.day });
      day = moment.day;
      previous = null;
    }
    if (message.id === options.firstUnreadId) {
      entries.push({ kind: 'unread' });
      previous = null;
    }
    const placed: Placed<M> = {
      message,
      moment,
      joins: canJoin(previous, { message, moment }, maxGap),
    };
    entries.push(placed);
    previous = placed;
  }
  return { entries, usedKeys };
}

/** Dividers yield their key to any message or earlier divider that already owns it. */
function takeDividerKey(preferred: string, usedKeys: Set<string>): string {
  let key = preferred;
  while (usedKeys.has(key)) key = `#${key}`;
  usedKeys.add(key);
  return key;
}

/**
 * Turns messages, oldest first, into the sequence to render: a date separator before the first
 * message of each day (in `timeZone`), the unread divider before
 * `firstUnreadId`, and each message with its group position. Consecutive messages by one author
 * group while each follows the last within `maxGap`; a date change, the unread divider, a system
 * notice, a message without an author and a failed send break groups.
 */
export function groupChatMessages<M extends ChatGroupableMessage>(
  messages: readonly M[],
  options: GroupChatMessagesOptions,
): Array<ChatSequenceItem<M>> {
  const { entries, usedKeys } = placeMessages(messages, options);
  return entries.map((entry, index): ChatSequenceItem<M> => {
    if (!('message' in entry)) {
      const preferred = entry.kind === 'date' ? `date-${entry.date}` : 'unread';
      return { ...entry, key: takeDividerKey(preferred, usedKeys) };
    }
    const next = entries[index + 1];
    const joinsNext = next !== undefined && 'message' in next && next.joins;
    return {
      kind: 'message',
      key: entry.message.id,
      message: entry.message,
      groupPosition: positionOf(entry.joins, joinsNext),
    };
  });
}
