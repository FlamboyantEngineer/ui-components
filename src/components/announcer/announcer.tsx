'use client';

import { createContext, memo, type ReactNode, useContext, useEffect, useState } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';

/** How urgently a screen reader reads an announcement: after what it is reading, or at once. */
export type AnnouncePoliteness = 'polite' | 'assertive';

export interface AnnounceOptions {
  /** `polite` (the default) waits for the reader to finish; `assertive` interrupts it. */
  politeness?: AnnouncePoliteness | undefined;
}

/** Reads `text` out through the nearest `Announcer`'s live regions. */
export type Announce = (text: string, options?: AnnounceOptions) => void;

export interface AnnouncerProps extends RefProps<HTMLElement>, BaseProps {
  /** The part of the page whose `useAnnounce` calls this announcer reads out. */
  children?: ReactNode;
}

const hooks = createHooks('announcer', ['polite', 'assertive', 'message']);

const AnnounceContext = createContext<Announce | null>(null);

/** Announcements outside an `Announcer` go nowhere, so a component works without one. */
function announceNowhere() {}

/** One announcement standing in its region; the id keys its element. */
interface Message {
  id: number;
  text: string;
}

type Messages = Record<AnnouncePoliteness, readonly Message[]>;

/**
 * How long an announcement stays in its region, in milliseconds, as React Aria's announcer keeps
 * it: long enough to be read, short enough that a reader browsing later meets no stale message.
 */
const clearDelay = 7000;

/**
 * An `announce` that adds each text as its own message to the region its politeness names, so
 * several announced in one tick are all read and a repeated text is read again, and removes each
 * `clearDelay` after it was added.
 * `dispose` clears the pending removals and the messages they would remove, so an announcer whose
 * effects are cleaned up while it stays mounted (StrictMode's check, a hidden `Activity`) keeps no
 * message past its delay.
 */
function createAnnouncements(setMessages: (update: (current: Messages) => Messages) => void) {
  let lastId = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const announce: Announce = (text, { politeness = 'polite' } = {}) => {
    lastId += 1;
    const id = lastId;
    setMessages((current) => ({
      ...current,
      [politeness]: [...current[politeness], { id, text }],
    }));
    const timer = setTimeout(() => {
      timers.delete(timer);
      setMessages((current) => ({
        ...current,
        [politeness]: current[politeness].filter((message) => message.id !== id),
      }));
    }, clearDelay);
    timers.add(timer);
  };
  const dispose = () => {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    setMessages(() => ({ polite: [], assertive: [] }));
  };
  return { announce, dispose };
}

type AnnouncerRegionsProps = Omit<AnnouncerProps, 'children'> & Messages;

/** A region's messages, each its own atomic element so an added one is read whole. */
function MessageList({ messages }: { messages: readonly Message[] }) {
  return messages.map((message) => (
    <div key={message.id} {...hooks.slot('message')} aria-atomic="true">
      {message.text}
    </div>
  ));
}

/**
 * The two live regions. Memoized, and given the messages and the caller's props one by one, so an
 * announcer drawn again with only new `children` leaves them alone (UIC-ANNOUNCER-1.5).
 */
const AnnouncerRegions = /* @__PURE__ */ memo(function AnnouncerRegions({
  ref,
  className,
  id,
  polite,
  assertive,
  ...rest
}: AnnouncerRegionsProps) {
  return (
    <VisuallyHidden ref={ref} id={id} {...hooks.root({ className, props: rest })}>
      <div {...hooks.slot('polite')} role="status" aria-live="polite">
        <MessageList messages={polite} />
      </div>
      <div {...hooks.slot('assertive')} role="alert" aria-live="assertive">
        <MessageList messages={assertive} />
      </div>
    </VisuallyHidden>
  );
});

/**
 * Two visually hidden live regions, one polite and one assertive, that `useAnnounce` calls in
 * `children` read out. Each announcer serves the components inside it, so a page may hold several
 * and an inner one serves its own part; nothing is shared through a global.
 */
export function Announcer({ children, ...regions }: AnnouncerProps) {
  const [messages, setMessages] = useState<Messages>({ polite: [], assertive: [] });
  const [{ announce, dispose }] = useState(() => createAnnouncements(setMessages));
  useEffect(() => dispose, [dispose]);
  return (
    <AnnounceContext value={announce}>
      {children}
      <AnnouncerRegions {...regions} polite={messages.polite} assertive={messages.assertive} />
    </AnnounceContext>
  );
}

/**
 * The nearest `Announcer`'s `announce(text, { politeness })`. Outside any announcer it does
 * nothing, so a component can announce without requiring one.
 */
export function useAnnounce(): Announce {
  return useContext(AnnounceContext) ?? announceNowhere;
}
