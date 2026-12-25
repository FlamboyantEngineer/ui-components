'use client';

// A polite, throttled live region that the activity parts announce their changes through.

import { useEffect, useRef, useState } from 'react';
import { useLatest } from '../../utils/use-latest.js';
import { type TranscriptNotice, useTranscriptNotice } from '../chat-transcript/chat-transcript.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';

export interface ActivityAnnouncerProps {
  /** The latest message to announce; an empty one announces nothing. */
  message: string;
  /** Runs as each message is announced. */
  onAnnounce?: (() => void) | undefined;
}

interface Announcement {
  /** Counts the announcements, so a repeated message replaces its text node and is read again. */
  id: number;
  text: string;
}

/** The shortest time between two announcements, in milliseconds. */
const announcementInterval = 2000;

/**
 * The announcement of `message`, at most one every two seconds: a message that arrives sooner waits
 * for the rest of the interval, and only the latest waiting message is announced. A message is
 * announced once; after an empty message the same text is announced again. `notice` announces it
 * instead when given, and is withdrawn when the announcer leaves before it was read.
 */
function useThrottledAnnouncement(
  { message, onAnnounce }: ActivityAnnouncerProps,
  notice: TranscriptNotice | null,
): Announcement {
  const [announcement, setAnnouncement] = useState<Announcement>({ id: 0, text: '' });
  const lastMessage = useRef('');
  const lastTime = useRef(-Infinity);
  const latestOnAnnounce = useLatest(onAnnounce);
  const withdraw = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    if (message === lastMessage.current) return undefined;
    if (message === '') {
      lastMessage.current = '';
      return undefined;
    }
    const announce = () => {
      lastMessage.current = message;
      lastTime.current = performance.now();
      if (notice) withdraw.current = notice(message);
      else setAnnouncement((previous) => ({ id: previous.id + 1, text: message }));
      latestOnAnnounce.current?.();
    };
    const wait = lastTime.current + announcementInterval - performance.now();
    if (wait <= 0) {
      announce();
      return undefined;
    }
    const timer = setTimeout(announce, wait);
    return () => clearTimeout(timer);
  }, [message, notice, latestOnAnnounce]);
  useEffect(
    () => () => {
      // Strict Mode mounts the effects again, which then announce the text once more.
      if (withdraw.current?.()) lastMessage.current = '';
    },
    [],
  );
  return announcement;
}

/**
 * A visually hidden polite status that announces `message` when it changes, throttled to one
 * announcement every two seconds. It starts empty, so a message present from the first render is
 * announced too. Inside a chat transcript the transcript's live region reads it out: a message that
 * streams is busy, which would hold back a region of its own.
 */
export function ActivityAnnouncer(props: ActivityAnnouncerProps) {
  const notice = useTranscriptNotice();
  const { id, text } = useThrottledAnnouncement(props, notice);
  if (notice) return null;
  return (
    <VisuallyHidden>
      <div role="status">{text ? <span key={id}>{text}</span> : null}</div>
    </VisuallyHidden>
  );
}
