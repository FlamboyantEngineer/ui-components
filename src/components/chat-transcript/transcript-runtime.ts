import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { TextOfModules } from '../../core/strings.js';
import type { chatStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import type { TranscriptAnnouncer } from './transcript-announcer.js';
import type { RevealAlignment } from './transcript-geometry.js';
import { createTranscriptRegistry, type TranscriptRegistry } from './transcript-registry.js';
import { createScrollKeeper, type ScrollKeeper } from './transcript-scroll.js';
import type { TranscriptSelection } from './transcript-selection.js';
import { createTabbablesManager, type TabbablesManager } from './transcript-tabbables.js';
import { createWindowModel, type WindowModel, type WindowRange } from './transcript-window.js';

/** `follow` keeps the latest message in view; `anchor` keeps the reader's sent message at the top. */
export type ChatTranscriptScrollMode = 'follow' | 'anchor';

/** What the transcript draws around its messages. */
export interface TranscriptUi {
  /** The reader scrolled away from the bottom. */
  isAway: boolean;
  /** Messages that arrived out of view since the reader scrolled away. */
  unseenCount: number;
  /** The first unread message is above the view. */
  isUnreadAbove: boolean;
}

/** The transcript's latest props and the React setters its runtime calls. */
export interface TranscriptSettings {
  /** The transcript's root, which takes focus when no message is left to. */
  rootRef: RefObject<HTMLElement | null>;
  scrollMode: ChatTranscriptScrollMode;
  /** The host names the conversation, so every change until another name belongs to it. */
  isNamed: boolean;
  /** A reply is in progress, so a sent message that stops it is a steer. */
  isReplying: boolean;
  virtualized: boolean;
  isInert: boolean;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  onLoadOlder?: (() => void) | undefined;
  highlightedMessageId?: string | undefined;
  firstUnreadId?: string | undefined;
  onRead?: ((lastSeenId: string) => void) | undefined;
  onViewChange?: ((newestInViewId: string | undefined) => void) | undefined;
  onEscape?: (() => void) | undefined;
  strings: TextOfModules<[typeof chatStrings, typeof commonStrings, typeof contentStrings]>;
  announcer: TranscriptAnnouncer;
  setUi: Dispatch<SetStateAction<TranscriptUi>>;
  setRange: Dispatch<SetStateAction<WindowRange | null>>;
  /** Opens the window of a virtualized transcript once its mounted children are measured. */
  setWindowed: Dispatch<SetStateAction<boolean>>;
  /** Renders again to mount a focus target or release temporary arrival mounts. */
  requestRender: () => void;
}

/** A message to bring into view; `focus: false` leaves focus where it is. */
export interface RevealTarget {
  key: string;
  align: RevealAlignment;
  focus?: boolean | undefined;
}

/** The transcript's long-lived state, outside React: elements, scroll keeping and bookkeeping. */
export interface TranscriptRuntime {
  registry: TranscriptRegistry;
  keeper: ScrollKeeper;
  /** Calls `listener` when the reader's input stops a glide, until the returned function runs. */
  watchInterruptions(listener: () => void): () => void;
  windowModel: WindowModel;
  tabbables: TabbablesManager;
  viewport: RefObject<HTMLDivElement | null>;
  feed: RefObject<HTMLDivElement | null>;
  spacer: RefObject<HTMLDivElement | null>;
  /** The children's keys at the last commit; `null` before the first. */
  keys: readonly string[] | null;
  indexOf: ReadonlyMap<string, number>;
  /** Reused while the order and the classification of the rows are stable. */
  messageKeys: readonly string[];
  positions: ReadonlyMap<string, number>;
  /** The keys of the children known to be parts between messages, at the last commit. */
  parts: ReadonlySet<string>;
  /** The keys of the children mounted at the last commit, in order. */
  mountedItems: readonly string[];
  /** The mounted messages, oldest first. */
  mounted: { keys: string[]; elements: HTMLElement[] };
  /** Children mounted at least once, so one of them that never registered is known not to be a message. */
  seen: Set<string>;
  activeKey: string | null;
  /** The message focus last left for another element, as an overlay it opened. */
  overlayKey: string | null;
  pendingFocus: RevealTarget | null;
  /** The messages the reader's selection covers, kept mounted. */
  selection: TranscriptSelection | null;
  /** The reader's last sent message, to know it again under another key. */
  sentKey: string | null;
  /** Arrivals out of view since the reader scrolled away. */
  unseen: Set<string>;
  /** Arrivals still streaming, announced once they complete. */
  streaming: Set<string>;
  olderRequested: boolean;
  /** Whether a reply was in progress at the last commit, before this one's arrivals. */
  wasReplying: boolean;
  wasLoadingOlder: boolean;
  handledHighlight: string | null;
  readKey: string | null;
  reportedKey: string | null;
  /** The newest message last reported in view to `onViewChange`; `null` for none. */
  viewedKey: string | null;
  timers: Map<'read' | 'page', ReturnType<typeof setTimeout>>;
  pageRequest: { source: HTMLElement; top: number } | null;
}

/** Creates the runtime once per transcript. */
export function createTranscriptRuntime(): TranscriptRuntime {
  const registry = createTranscriptRegistry();
  const viewport: RefObject<HTMLDivElement | null> = { current: null };
  const spacer: RefObject<HTMLDivElement | null> = { current: null };
  let onInterrupted: (() => void) | null = null;
  const runtime: TranscriptRuntime = {
    registry,
    keeper: createScrollKeeper(
      {
        viewport: () => viewport.current,
        spacer: () => spacer.current,
        element: (key) => registry.element(key),
        mounted: () => runtime.mounted,
      },
      { onInterrupted: () => onInterrupted?.() },
    ),
    watchInterruptions(listener) {
      onInterrupted = listener;
      return () => {
        onInterrupted = null;
      };
    },
    windowModel: createWindowModel(),
    tabbables: createTabbablesManager(registry),
    viewport,
    feed: { current: null },
    spacer,
    keys: null,
    indexOf: new Map(),
    messageKeys: [],
    positions: new Map(),
    parts: new Set(),
    mountedItems: [],
    mounted: { keys: [], elements: [] },
    seen: new Set(),
    activeKey: null,
    overlayKey: null,
    pendingFocus: null,
    selection: null,
    sentKey: null,
    unseen: new Set(),
    streaming: new Set(),
    olderRequested: false,
    wasReplying: false,
    wasLoadingOlder: false,
    handledHighlight: null,
    readKey: null,
    reportedKey: null,
    viewedKey: null,
    timers: new Map(),
    pageRequest: null,
  };
  return runtime;
}

/**
 * Whether a child is a message: not one of the family's parts (among `parts`, the last commit's
 * unless a render passes its own), and either registered as a message or, a child of another
 * kind, never mounted to say otherwise.
 */
export function isTranscriptMessage(
  runtime: TranscriptRuntime,
  key: string,
  parts: ReadonlySet<string> = runtime.parts,
): boolean {
  if (parts.has(key)) return false;
  return runtime.registry.hasRegistered(key) || !runtime.seen.has(key);
}

/** The newest message's key. */
export function findLastMessageKey(runtime: TranscriptRuntime): string | null {
  return runtime.messageKeys.findLast((key) => runtime.registry.hasRegistered(key)) ?? null;
}

/**
 * A rollback can remove the last receipt. Its closest surviving predecessor is still read.
 * An unsettled receipt for a removed row cannot finish its delay.
 */
function retainReadPosition(runtime: TranscriptRuntime, previous: readonly string[]) {
  const { reportedKey, readKey, positions } = runtime;
  if (reportedKey !== null && !positions.has(reportedKey)) {
    const end = previous.indexOf(reportedKey);
    runtime.reportedKey =
      previous.findLast((key, index) => index < end && positions.has(key)) ?? null;
  }
  if (readKey !== null && !positions.has(readKey)) {
    clearTimeout(runtime.timers.get('read'));
    runtime.timers.delete('read');
    runtime.readKey = runtime.reportedKey;
  }
}

/** Drops the messages the host took out: they are neither new nor still streaming. */
function forgetRemoved(kept: Set<string>, positions: ReadonlyMap<string, number>) {
  for (const key of kept) if (!positions.has(key)) kept.delete(key);
}

/** Re-reads which messages are mounted, after a commit. */
export function refreshMounted(runtime: TranscriptRuntime, orderChanged: boolean) {
  let reindex = orderChanged;
  const keys: string[] = [];
  const elements: HTMLElement[] = [];
  for (const key of runtime.mountedItems) {
    runtime.seen.add(key);
    // A wrapper is assumed to contain a message until its first mount proves otherwise.
    if (!reindex && runtime.positions.has(key) !== isTranscriptMessage(runtime, key))
      reindex = true;
    const element = runtime.registry.element(key);
    if (element) {
      keys.push(key);
      elements.push(element);
    }
  }
  runtime.mounted = { keys, elements };
  if (reindex) {
    const previous = runtime.messageKeys;
    runtime.messageKeys = (runtime.keys ?? []).filter((key) => isTranscriptMessage(runtime, key));
    runtime.positions = new Map(runtime.messageKeys.map((key, index) => [key, index + 1]));
    retainReadPosition(runtime, previous);
    forgetRemoved(runtime.unseen, runtime.positions);
    forgetRemoved(runtime.streaming, runtime.positions);
  }
}

/** The child key of a message id the host names, if any. */
export function resolveMessageKey(runtime: TranscriptRuntime, id: string | undefined) {
  return id === undefined ? undefined : runtime.registry.keyFor(id);
}

/** Publishes the tab stop, positions and highlight each message reads. */
export function publishView(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const { activeKey: active, positions } = runtime;
  const highlighted = resolveMessageKey(runtime, settings.highlightedMessageId) ?? null;
  const tabStopKey =
    active !== null && positions.has(active) ? active : findLastMessageKey(runtime);
  runtime.registry.view.set({
    tabStopKey: settings.isInert ? null : tabStopKey,
    highlightedKey: highlighted !== null && positions.has(highlighted) ? highlighted : null,
    positions,
    setSize: settings.hasOlder ? -1 : positions.size,
  });
}

/**
 * The text a message announces without a summary: the text of the content it registered (else of
 * the whole message), whitespace collapsed.
 */
export function readMessageText(runtime: TranscriptRuntime, key: string): string {
  const element = runtime.registry.content(key) ?? runtime.registry.element(key);
  return (element?.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
}

/** Stop pending work, keeping only receipts already reported to the app. */
export function cancelPendingReports(runtime: TranscriptRuntime) {
  for (const timer of runtime.timers.values()) clearTimeout(timer);
  runtime.timers.clear();
  runtime.readKey = runtime.reportedKey;
  runtime.pageRequest = null;
}

/** Starts over for another conversation. */
export function resetConversation(runtime: TranscriptRuntime) {
  runtime.registry.forgetUnmounted();
  runtime.seen.clear();
  runtime.keeper.reset();
  runtime.windowModel.reset();
  runtime.activeKey = null;
  runtime.overlayKey = null;
  runtime.sentKey = null;
  runtime.selection = null;
  runtime.unseen.clear();
  runtime.streaming.clear();
  runtime.reportedKey = null;
  runtime.handledHighlight = null;
  runtime.olderRequested = false;
  runtime.wasLoadingOlder = false;
  cancelPendingReports(runtime);
}
