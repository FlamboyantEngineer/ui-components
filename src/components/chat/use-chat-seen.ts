'use client';

// Keeps what the reader has seen of a conversation for a badge or a notification (UIC-CHAT-46.4).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLatest } from '../../utils/use-latest.js';
import type { ChatMessageData } from './chat-conversation.js';
import {
  type ChatSeen,
  type ChatSeenOptions,
  type ChatUnseenCount,
  type ChatUnseenItem,
  countChatItems,
  isSameChatSeen,
  listUnseenChatItems,
  markAllChatSeen,
  markChatSeen,
} from './chat-seen.js';

export interface UseChatSeenOptions extends ChatSeenOptions {
  /** The conversation, oldest first, as the `Chat` gets it. */
  messages: readonly ChatMessageData[];
  /**
   * Where the reader had got to, such as a position the host stored; `null` for nothing seen yet.
   * Without it, the first messages there are (the history) count as seen.
   */
  defaultSeen?: ChatSeen | null | undefined;
  /** Called with each new position, for the host to store it. */
  onSeenChange?: ((seen: ChatSeen) => void) | undefined;
  /**
   * Called with what has just arrived unseen, oldest first, each item once: a hook for a
   * notification. What was already unseen when the hook started is not reported.
   */
  onUnseen?: ((items: readonly ChatUnseenItem[]) => void) | undefined;
}

export interface ChatSeenState {
  /** Pass to the `Chat`'s `seen`. */
  seen: ChatSeen | undefined;
  /** Pass to the `Chat`'s `onSeenChange`. */
  onSeenChange: (seen: ChatSeen) => void;
  /** What the reader has not seen, oldest first; filter it by `kind`. */
  unseen: readonly ChatUnseenItem[];
  /** How many unseen messages and tool calls, for a badge. */
  count: ChatUnseenCount;
  /** Counts everything as seen, as a "Mark as read" command does. */
  markAllSeen: () => void;
}

/** A key for an unseen item, to report it once. */
const itemKey = (item: ChatUnseenItem) => `${item.kind}:${item.messageId}:${item.toolCallId ?? ''}`;

/**
 * Reports each unseen item once, leaving out those unseen when the hook started and those the chat
 * marked seen in the same commit (`isUnseen`), as a message arriving in a shown chat is.
 */
function useUnseenReports(
  unseen: readonly ChatUnseenItem[],
  isUnseen: (key: string) => boolean,
  onUnseen: UseChatSeenOptions['onUnseen'],
) {
  const reported = useRef<Set<string> | null>(null);
  const latest = useLatest({ isUnseen, onUnseen });
  useEffect(() => {
    if (reported.current === null) {
      reported.current = new Set(unseen.map(itemKey));
      return;
    }
    const known = reported.current;
    const fresh = unseen.filter((item) => !known.has(itemKey(item)));
    for (const item of fresh) known.add(itemKey(item));
    const still = fresh.filter((item) => latest.current.isUnseen(itemKey(item)));
    if (still.length > 0) latest.current.onUnseen?.(still);
  }, [unseen, latest]);
}

/**
 * What the reader has seen of a conversation, wherever the `Chat` shows (a tab, a dock pane), and
 * what arrived since: unseen messages and tool calls apart, so the host can badge its tab with one
 * or both, and a callback for a notification.
 */
export function useChatSeen(options: UseChatSeenOptions): ChatSeenState {
  const { messages, currentUserId, defaultSeen, onSeenChange } = options;
  const [stored, setStored] = useState<ChatSeen | null | undefined>(defaultSeen);
  // Until a position is set, the history the hook first gets counts as seen.
  const seen = stored === undefined ? markAllChatSeen(messages) : (stored ?? undefined);
  const latestChange = useLatest(onSeenChange);
  // The position as the latest commit drew it, moved on at once by a change in between.
  const latestSeen = useRef(seen);
  useLayoutEffect(() => {
    latestSeen.current = seen;
  });
  const change = (next: ChatSeen | undefined) => {
    if (!next || isSameChatSeen(next, latestSeen.current)) return;
    latestSeen.current = next;
    setStored(next);
    latestChange.current?.(next);
  };
  if (stored === undefined && seen) setStored(seen);
  const unseen = useMemo(
    () => listUnseenChatItems(messages, seen, { currentUserId }),
    [messages, seen, currentUserId],
  );
  // The chat's own effects run first, and may have marked an arrival seen since this render.
  const isUnseen = (key: string) =>
    listUnseenChatItems(messages, latestSeen.current, { currentUserId }).some(
      (item) => itemKey(item) === key,
    );
  useUnseenReports(unseen, isUnseen, options.onUnseen);
  const count = useMemo(() => countChatItems(unseen), [unseen]);
  return {
    seen,
    onSeenChange: change,
    unseen,
    count,
    markAllSeen: () => change(markAllChatSeen(messages, latestSeen.current)),
  };
}

/** The `Chat`'s props that keep what the reader has seen. */
interface ChatSeenProps {
  messages: readonly ChatMessageData[];
  seen?: ChatSeen | undefined;
  onSeenChange?: ((seen: ChatSeen) => void) | undefined;
}

/**
 * Moves the `Chat`'s seen position on as the reader sees messages, and as the message they see
 * fills in: the transcript's view handler, or none without `onSeenChange`.
 */
export function useSeenTracking(props: ChatSeenProps) {
  const viewed = useRef<string | undefined>(undefined);
  const latest = useLatest(props);
  const [advance] = useState(() => () => {
    const { messages, seen, onSeenChange } = latest.current;
    const id = viewed.current;
    if (id === undefined || !onSeenChange) return;
    const next = markChatSeen(messages, id, seen);
    if (next && !isSameChatSeen(next, seen)) onSeenChange(next);
  });
  // The view reports in the transcript's commit, before this render's props are the latest.
  useEffect(advance, [props.messages, props.seen, advance]);
  if (!props.onSeenChange) return undefined;
  return (id: string | undefined) => {
    viewed.current = id;
    advance();
  };
}
