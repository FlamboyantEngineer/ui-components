'use client';

import { useCallback, useEffect, useInsertionEffect, useRef, useState } from 'react';
import type { TextOfModules } from '../../core/strings.js';
import type { chatStrings } from '../../core/strings/index.js';
import { REANNOUNCE_MARK } from '../../utils/reannounce.js';
import { useLatest } from '../../utils/use-latest.js';
import { useRestartingTimer } from '../../utils/use-restarting-timer.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { transcriptHooks as hooks } from './transcript-hooks.js';

/** A message to announce: its author's name (`null` for a notice) and its text. */
interface MessageAnnouncement {
  author: string | null;
  text: string;
}

/**
 * Queues a status, such as older messages loading. The result withdraws it again and tells whether
 * it was still waiting to be read.
 */
export type TranscriptNotice = (text: string) => () => boolean;

/** The transcript's announcer: what its live region reads, and how to queue more. */
export interface TranscriptAnnouncer {
  text: string;
  /** Discards everything belonging to the previous conversation. */
  reset(): void;
  /** Queues a new message; several within a second are announced as a count. */
  message(announcement: MessageAnnouncement): void;
  /** Keeps its identity between renders. */
  notice: TranscriptNotice;
}

/** A waiting status; an object, so one of two with the same text can be withdrawn. */
interface QueuedNotice {
  text: string;
}

/** Announcements are spaced at least this far apart, in milliseconds. */
const announceInterval = 1000;

/** One announcement for everything queued: the statuses, then the message or the count of them. */
function composeAnnouncement(
  messages: readonly MessageAnnouncement[],
  notices: readonly QueuedNotice[],
  strings: TextOfModules<[typeof chatStrings]>,
): string {
  const [first] = messages;
  const parts = notices.map((notice) => notice.text);
  if (messages.length > 1) parts.push(strings.newMessageCount(messages.length));
  else if (first) parts.push(strings.newMessageAnnouncement(first.author, first.text));
  return parts.join(' ');
}

/**
 * Queues announcements and reads them out through one polite live region at most once a
 * second: the first right away, then what arrived meanwhile as one announcement.
 */
export function useTranscriptAnnouncer(
  strings: TextOfModules<[typeof chatStrings]>,
  isInert: boolean,
): TranscriptAnnouncer {
  const [text, setText] = useState('');
  const queue = useRef({ messages: [] as MessageAnnouncement[], notices: [] as QueuedNotice[] });
  const timer = useRestartingTimer();
  const stringsRef = useLatest(strings);
  const paused = useRef(isInert);

  // A child can register a finished stream in its layout effect, before the transcript's
  // layout effects run. Pause announcements before any child can drain the queue.
  useInsertionEffect(() => {
    paused.current = isInert;
  }, [isInert]);

  const pump = useCallback(() => {
    const announce = () => {
      if (timer.isRunning() || paused.current) return;
      const { messages, notices } = queue.current;
      if (messages.length === 0 && notices.length === 0) return;
      const next = composeAnnouncement(messages, notices, stringsRef.current);
      queue.current = { messages: [], notices: [] };
      // A repeated announcement still changes the region, so it is read again.
      setText((current) => (current === next ? `${next}${REANNOUNCE_MARK}` : next));
      timer.start(announceInterval, announce);
    };
    announce();
  }, [stringsRef, timer]);

  // Group anything received behind a blocking status into one announcement on return.
  useEffect(() => {
    if (!isInert) pump();
  }, [isInert, pump]);

  const notice = useCallback(
    (added: string) => {
      const entry = { text: added };
      queue.current.notices.push(entry);
      pump();
      return () => {
        const { notices } = queue.current;
        const index = notices.indexOf(entry);
        if (index !== -1) notices.splice(index, 1);
        return index !== -1;
      };
    },
    [pump],
  );

  return {
    text,
    notice,
    reset() {
      timer.cancel();
      queue.current = { messages: [], notices: [] };
      setText('');
    },
    message(announcement) {
      queue.current.messages.push(announcement);
      pump();
    },
  };
}

/** The visually hidden live region the announcer reads through. */
export function TranscriptAnnouncerRegion({ text }: { text: string }) {
  return (
    <VisuallyHidden className={hooks.slotClass('announcer')} role="status">
      {text}
    </VisuallyHidden>
  );
}
