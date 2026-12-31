import { createValueStore, type ValueStore } from '../../utils/value-store.js';
import type { ChatMessageOrigin, ChatMessageStatus } from './chat-message.js';

/** What a message tells the transcript about itself, for announcements and scrolling. */
export interface TranscriptMessageEntry {
  /** The message's own id (its DOM id), when it differs from its child's key. */
  id: string | undefined;
  /** The author's display name; none for a system notice. */
  authorName: string | undefined;
  /** A plain-text summary to announce; defaults to the message's text. */
  summary: string | undefined;
  origin: ChatMessageOrigin;
  status: ChatMessageStatus;
  /** Why it failed, which the transcript announces. */
  error: string | undefined;
  /** Sent into a reply that runs on after it (a steer): the view stays where it is. */
  isSteer?: boolean | undefined;
  /**
   * Said or heard already in a voice session: its arrival neither moves the view nor is announced.
   */
  isQuiet?: boolean | undefined;
}

/** What each message reads back from the transcript. */
export interface TranscriptView {
  /** The one message in the tab order. */
  tabStopKey: string | null;
  /** The message marked as highlighted. */
  highlightedKey: string | null;
  /** Each message's position among the messages, from 1. */
  positions: ReadonlyMap<string, number>;
  /** How many messages there are, or -1 while older ones may still load. */
  setSize: number;
}

/** Called when a message registers or changes what it tells the transcript. */
type TranscriptEntryListener = (
  key: string,
  entry: TranscriptMessageEntry,
  previous: TranscriptMessageEntry | undefined,
) => void;

/** The messages a transcript holds, by key, and the view state they read. */
export interface TranscriptRegistry {
  readonly view: ValueStore<TranscriptView>;
  register(key: string, entry: TranscriptMessageEntry): void;
  unregister(key: string): void;
  entry(key: string): TranscriptMessageEntry | undefined;
  /** Whether the key has registered as a message since the transcript mounted. */
  hasRegistered(key: string): boolean;
  attach(key: string, element: HTMLElement | null): void;
  element(key: string): HTMLElement | null;
  /** Records the element holding a message's content, whose text it announces. */
  attachContent(key: string, element: HTMLElement | null): void;
  content(key: string): HTMLElement | null;
  /** The key of a message's element. */
  keyOf(element: Element): string | undefined;
  /** The child key of a message id: the same, unless the message registered its own id. */
  keyFor(id: string): string;
  /** The message id of a child key: the message's own id, else the key. */
  idFor(key: string): string;
  listen(listener: TranscriptEntryListener): () => void;
  /**
   * Forgets the keys and ids of every message that is not registered now, for another
   * conversation: its messages registered before the transcript's own commit, so they stay.
   */
  forgetUnmounted(): void;
}

/** The view before a transcript fills it, and outside one. */
export const emptyView: TranscriptView = {
  tabStopKey: null,
  highlightedKey: null,
  positions: new Map(),
  setSize: 0,
};

/** Creates the registry a transcript shares with its messages through context. */
export function createTranscriptRegistry(): TranscriptRegistry {
  const entries = new Map<string, TranscriptMessageEntry>();
  const registered = new Set<string>();
  const elements = new Map<string, HTMLElement>();
  const contents = new Map<string, HTMLElement>();
  const keys = new WeakMap<Element, string>();
  const listeners = new Set<TranscriptEntryListener>();
  const keysById = new Map<string, string>();
  const idsByKey = new Map<string, string>();
  const forgetId = (key: string, id: string) => {
    idsByKey.delete(key);
    if (keysById.get(id) === key) keysById.delete(id);
  };
  return {
    view: createValueStore(emptyView),
    register(key, entry) {
      const previous = entries.get(key);
      entries.set(key, entry);
      registered.add(key);
      const previousId = idsByKey.get(key);
      if (previousId !== undefined && previousId !== entry.id) forgetId(key, previousId);
      if (entry.id !== undefined && entry.id !== key) {
        keysById.set(entry.id, key);
        idsByKey.set(key, entry.id);
      }
      for (const listener of listeners) listener(key, entry, previous);
    },
    unregister: (key) => entries.delete(key),
    entry: (key) => entries.get(key),
    hasRegistered: (key) => registered.has(key),
    attach(key, element) {
      if (element) {
        elements.set(key, element);
        keys.set(element, key);
      } else {
        elements.delete(key);
      }
    },
    element: (key) => elements.get(key) ?? null,
    attachContent(key, element) {
      if (element) contents.set(key, element);
      else contents.delete(key);
    },
    content: (key) => contents.get(key) ?? null,
    keyOf(element) {
      const key = keys.get(element);
      return key !== undefined && elements.get(key) === element ? key : undefined;
    },
    keyFor: (id) => keysById.get(id) ?? id,
    idFor: (key) => idsByKey.get(key) ?? key,
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    forgetUnmounted() {
      for (const key of registered) if (!entries.has(key)) registered.delete(key);
      for (const [key, id] of idsByKey) if (!entries.has(key)) forgetId(key, id);
    },
  };
}
