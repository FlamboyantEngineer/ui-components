'use client';

import {
  createContext,
  type RefCallback,
  useCallback,
  useContext,
  useLayoutEffect,
  useSyncExternalStore,
} from 'react';
import { createValueStore } from '../../utils/value-store.js';
import type { TranscriptNotice } from './transcript-announcer.js';
import {
  emptyView,
  type TranscriptMessageEntry,
  type TranscriptRegistry,
  type TranscriptView,
} from './transcript-registry.js';

/** Props a message spreads on its `<article>` so the transcript can find, focus and mark it. */
interface TranscriptMessageProps {
  ref?: RefCallback<HTMLElement> | undefined;
  tabIndex?: number | undefined;
  'aria-posinset'?: number | undefined;
  'aria-setsize'?: number | undefined;
  'data-highlighted'?: 'true' | undefined;
  'data-message-id'?: string | undefined;
}

/** The transcript's registry, for the messages inside it. */
export const TranscriptContext = createContext<TranscriptRegistry | null>(null);

/** The key of the transcript child a message renders inside. */
export const TranscriptItemContext = createContext<string | null>(null);

/** Reads a text out through the transcript's live region; `null` outside a transcript. */
export const TranscriptNoticeContext = createContext<TranscriptNotice | null>(null);

const detachedView = createValueStore(emptyView);

/** One value read from the transcript's view store for this message. */
function useViewValue<T>(
  registry: TranscriptRegistry | null,
  select: (view: TranscriptView) => T,
): T {
  const store = registry?.view ?? detachedView;
  const read = () => select(store.get());
  return useSyncExternalStore(store.subscribe, read, read);
}

/**
 * The ref for the element holding a message's content, so the transcript announces its text
 * whatever else the message draws. Outside a transcript it records nothing.
 */
export function useTranscriptContentRef(): RefCallback<HTMLElement> {
  const registry = useContext(TranscriptContext);
  const key = useContext(TranscriptItemContext);
  return useCallback(
    (element: HTMLElement | null) => {
      if (registry && key !== null) registry.attachContent(key, element);
    },
    [registry, key],
  );
}

/**
 * How a part of a message announces a change: through the transcript's live region, which stands
 * outside the message, since a streaming message is busy and holds its own regions back. `null`
 * outside a transcript, where the part needs a live region of its own.
 */
export function useTranscriptNotice(): TranscriptNotice | null {
  return useContext(TranscriptNoticeContext);
}

/** Whether the component renders as a child of a transcript, which then announces for it. */
export function useIsInTranscript(): boolean {
  const registry = useContext(TranscriptContext);
  const key = useContext(TranscriptItemContext);
  return registry !== null && key !== null;
}

/**
 * Registers a message with the transcript it renders in and returns the props for its
 * `<article>`: its place in the transcript's single tab stop, its position in the feed and the
 * highlight. Outside a transcript it returns no props.
 */
export function useTranscriptMessage({
  id,
  authorName,
  summary,
  origin,
  status,
  error,
  isSteer,
  isQuiet,
}: TranscriptMessageEntry): TranscriptMessageProps {
  const registry = useContext(TranscriptContext);
  const key = useContext(TranscriptItemContext);
  const isInside = registry !== null && key !== null;
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (registry && key !== null) registry.attach(key, element);
    },
    [registry, key],
  );
  useLayoutEffect(() => {
    if (registry && key !== null) {
      registry.register(key, { id, authorName, summary, origin, status, error, isSteer, isQuiet });
    }
  }, [registry, key, id, authorName, summary, origin, status, error, isSteer, isQuiet]);
  useLayoutEffect(() => {
    if (!registry || key === null) return undefined;
    return () => {
      registry.unregister(key);
    };
  }, [registry, key]);
  const tabIndex = useViewValue(registry, (view) => (view.tabStopKey === key ? 0 : -1));
  const position = useViewValue(registry, (view) => view.positions.get(key ?? ''));
  const setSize = useViewValue(registry, (view) => view.setSize);
  const isHighlighted = useViewValue(
    registry,
    (view) => key !== null && view.highlightedKey === key,
  );
  if (!isInside) return {};
  return {
    ref,
    tabIndex,
    'data-message-id': id ?? key ?? undefined,
    'aria-posinset': position,
    'aria-setsize': position === undefined ? undefined : setSize,
    'data-highlighted': isHighlighted ? 'true' : undefined,
  };
}
