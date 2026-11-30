'use client';

import { createContext, memo, type ReactNode, useContext, useEffect, useState } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { REANNOUNCE_MARK } from '../../utils/reannounce.js';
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

const hooks = createHooks('announcer', ['polite', 'assertive']);

const AnnounceContext = createContext<Announce | null>(null);

/** Announcements outside an `Announcer` go nowhere, so a component works without one. */
function announceNowhere() {}

/** The text a region shows next: a repeat gains an invisible mark so the region still changes. */
function nextText(current: string, text: string): string {
  return current === text ? `${text}${REANNOUNCE_MARK}` : text;
}

type Messages = Record<AnnouncePoliteness, string>;

/**
 * How long an announcement stays in its region, in milliseconds, as React Aria's announcer keeps
 * it: long enough to be read, short enough that a reader browsing later meets no stale message.
 */
const clearDelay = 7000;

/** Empties the region `politeness` names once its message has stood for `clearDelay`. */
function useClearAfterDelay(
  message: string,
  politeness: AnnouncePoliteness,
  setMessages: (update: (current: Messages) => Messages) => void,
) {
  useEffect(() => {
    if (message === '') return;
    const timer = setTimeout(
      () => setMessages((current) => ({ ...current, [politeness]: '' })),
      clearDelay,
    );
    return () => clearTimeout(timer);
  }, [message, politeness, setMessages]);
}

/** An `announce` that writes into the region its politeness names. */
function createAnnounce(setMessages: (update: (current: Messages) => Messages) => void): Announce {
  return (text, { politeness = 'polite' } = {}) =>
    setMessages((current) => ({ ...current, [politeness]: nextText(current[politeness], text) }));
}

type AnnouncerRegionsProps = Omit<AnnouncerProps, 'children'> & Messages;

/**
 * The two live regions. Memoized, and given the messages and the caller's props one by one, so an
 * announcer drawn again with only new `children` leaves them alone (UIC-ANNOUNCER-1.5).
 */
const AnnouncerRegions = memo(function AnnouncerRegions({
  ref,
  className,
  id,
  polite,
  assertive,
  ...rest
}: AnnouncerRegionsProps) {
  return (
    <VisuallyHidden ref={ref} id={id} {...hooks.root({ className, props: rest })}>
      <div {...hooks.slot('polite')} role="status" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div {...hooks.slot('assertive')} role="alert" aria-live="assertive" aria-atomic="true">
        {assertive}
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
  const [messages, setMessages] = useState<Messages>({ polite: '', assertive: '' });
  const [announce] = useState(() => createAnnounce(setMessages));
  useClearAfterDelay(messages.polite, 'polite', setMessages);
  useClearAfterDelay(messages.assertive, 'assertive', setMessages);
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
