'use client';

import {
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useText } from '../../core/provider.js';
import { chatStrings, commonStrings, contentStrings } from '../../core/strings/index.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { requireDefined } from '../../utils/require-defined.js';
import { useLatest } from '../../utils/use-latest.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { type TranscriptNotice, useTranscriptAnnouncer } from './transcript-announcer.js';
import {
  adoptReplacedKey,
  applyArrivals,
  applyHighlight,
  countUnseen,
  focusMessage,
  noteOlder,
  rememberReplying,
  resolveChange,
} from './transcript-commit.js';
import { findFocusHolder, restoreLostFocus } from './transcript-focus.js';
import type { TranscriptOrder } from './transcript-heights.js';
import {
  collectTranscriptKeys,
  diffTranscriptKeys,
  type TranscriptChange,
  type TranscriptItem,
} from './transcript-items.js';
import type { TranscriptNavigation } from './transcript-keyboard.js';
import { collectForced, countUnread, type TranscriptKeys } from './transcript-keys.js';
import { measureWindow, useObservers } from './transcript-observers.js';
import {
  cancelPendingReports,
  createTranscriptRuntime,
  findLastMessageKey,
  isTranscriptMessage,
  publishView,
  refreshMounted,
  resetConversation,
  resolveMessageKey,
  type TranscriptRuntime,
  type TranscriptSettings,
  type TranscriptUi,
} from './transcript-runtime.js';
import { useSelectedMessages } from './transcript-selection.js';
import {
  beginPaging,
  cancelPaging,
  focusAfterPaging,
  noteSeen,
  reportViewGone,
  syncWithScroll,
} from './transcript-sync.js';
import { resolveTailRange, selectMounted, type WindowRange } from './transcript-window.js';

/** The transcript's props that drive its behaviour. */
type TranscriptOptions = Omit<
  TranscriptSettings,
  'strings' | 'announcer' | 'setUi' | 'setRange' | 'setWindowed' | 'requestRender'
> &
  TranscriptRows;

export interface TranscriptRows {
  items: readonly TranscriptItem[];
  renderAt?: ((index: number) => ReactNode) | undefined;
}

/** What the transcript renders and wires up. */
export interface TranscriptModel extends TranscriptRows {
  runtime: TranscriptRuntime;
  order: TranscriptOrder;
  /** The indices of the children to mount, or `null` to mount them all. */
  mounted: number[] | null;
  ui: TranscriptUi;
  unreadCount: number;
  announcement: string;
  /** Queues a status for the live region, for the parts of its messages. */
  notice: TranscriptNotice;
  navigation: TranscriptNavigation;
  onScroll: () => void;
  jumpToLatest: () => void;
  jumpToUnread: () => void;
}

const initialUi: TranscriptUi = { isAway: false, unseenCount: 0, isUnreadAbove: false };

/** A commit's keys and window, with how the keys changed since the last commit that read them. */
interface CommitInput extends TranscriptKeys {
  mountedItems: string[];
  change: TranscriptChange;
}

const noChange: TranscriptChange = { isReset: false, arrivals: [], older: [] };

/** What a commit's pass reads besides the keys and window. */
function readPassSettings(settings: TranscriptSettings) {
  const { scrollMode, highlightedMessageId, hasOlder, isLoadingOlder, firstUnreadId } = settings;
  const { virtualized, isInert } = settings;
  return {
    scrollMode,
    highlightedMessageId,
    hasOlder,
    hasLoader: settings.onLoadOlder !== undefined,
    hasReadHandler: settings.onRead !== undefined,
    hasViewHandler: settings.onViewChange !== undefined,
    isLoadingOlder,
    firstUnreadId,
    virtualized,
    isInert,
  };
}

/** Lets go of an anchored message that left, or once the transcript follows its end instead. */
function releaseAnchor(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const anchor = runtime.keeper.anchorKey();
  if (anchor !== null && (settings.scrollMode !== 'anchor' || !runtime.positions.has(anchor)))
    runtime.keeper.anchor(null);
}

/** Focuses the message a focus request waited on, once a commit mounted it. */
function flushPendingFocus(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const pending = runtime.pendingFocus;
  runtime.pendingFocus = null;
  if (pending && !settings.isInert && runtime.registry.element(pending.key))
    focusMessage(runtime, settings, pending);
}

/** Records what a commit rendered, for the next commit to compare with. */
function recordCommit(runtime: TranscriptRuntime, commit: CommitInput) {
  runtime.keys = commit.keys;
  runtime.indexOf = commit.indexOf;
  runtime.parts = commit.parts;
  runtime.mountedItems = commit.mountedItems;
}

/**
 * Processes a commit that changed the keys, the window or the settings the pass reads: arrivals,
 * scroll keeping, announcements, highlight and pending focus. A commit that changed none of them,
 * such as a token streaming into a message, only flushes a pending focus; the content's resize
 * keeps the scroll position.
 */
function useCommit(
  runtime: TranscriptRuntime,
  latest: RefObject<TranscriptSettings>,
  commit: CommitInput,
) {
  const lastPass = useRef<{ mountedItems: string[]; settings: object } | null>(null);
  // Activity can reinstall effects without changing the rows. Measure again on reveal.
  useLayoutEffect(
    () => () => {
      lastPass.current = null;
      cancelPendingReports(runtime);
      reportViewGone(runtime, latest.current);
    },
    [runtime, latest],
  );
  useLayoutEffect(() => {
    const settings = latest.current;
    const passSettings = readPassSettings(settings);
    const isNewKeys = runtime.keys !== commit.keys || runtime.parts !== commit.parts;
    const last = lastPass.current;
    if (
      !isNewKeys &&
      last?.mountedItems === commit.mountedItems &&
      isShallowEqual(last.settings, passSettings)
    ) {
      flushPendingFocus(runtime, settings);
      return;
    }
    lastPass.current = { mountedItems: commit.mountedItems, settings: passSettings };
    recordCommit(runtime, commit);
    const change = isNewKeys ? resolveChange(runtime, settings, commit.change) : noChange;
    const focused = findFocusHolder(runtime);
    if (change.isReset) {
      resetConversation(runtime);
      settings.announcer.reset();
    }
    measureWindow(runtime, settings);
    // Every child a transcript had mounted is measured by now, so its window can open.
    settings.setWindowed(settings.virtualized);
    const previous = runtime.messageKeys;
    refreshMounted(runtime, isNewKeys);
    const arrivals = adoptReplacedKey(runtime, previous, change.arrivals);
    releaseAnchor(runtime, settings);
    publishView(runtime, settings);
    if (!applyArrivals(runtime, settings, arrivals)) runtime.keeper.settle();
    countUnseen(runtime, arrivals);
    noteOlder(runtime, settings, change.older);
    restoreLostFocus(runtime, settings, {
      key: focused,
      previous: change.isReset ? [] : previous,
    });
    if (!settings.isInert) applyHighlight(runtime, settings);
    flushPendingFocus(runtime, settings);
    syncWithScroll(runtime, settings);
    // Arrivals must register and be measured in the DOM before their temporary mounts release.
    if (settings.virtualized && change.arrivals.length > 0) settings.requestRender();
  });
  // After every render's pass, so the next one's arrivals know whether a reply ran before them.
  useLayoutEffect(() => rememberReplying(runtime, latest.current));
}

/** The keyboard model's view of the transcript. */
function createNavigation(
  runtime: TranscriptRuntime,
  latest: RefObject<TranscriptSettings>,
  onEscape: (() => void) | undefined,
): TranscriptNavigation {
  return {
    registry: runtime.registry,
    tabbables: runtime.tabbables,
    messageKeys: () => runtime.messageKeys,
    focusMessage: (key, align) => focusMessage(runtime, latest.current, { key, align }),
    onActiveChange(key, isLeaving) {
      cancelPaging(runtime);
      // Focus moving about inside the overlay bubbles here too, and keeps the message.
      runtime.overlayKey = isLeaving ? (runtime.activeKey ?? runtime.overlayKey) : null;
      runtime.activeKey = key;
      publishView(runtime, latest.current);
      if (key !== null) noteSeen(runtime, latest.current, key);
    },
    onPage: (source) => beginPaging(runtime, source),
    cancelPaging: () => cancelPaging(runtime),
    onEscape,
  };
}

function useTranscriptOrder(runtime: TranscriptRuntime, items: readonly TranscriptItem[]) {
  // New children with the same keys, as each streamed token brings, keep the same keys array.
  const order = useMemo(() => collectTranscriptKeys(items), [items]);
  const keys = useShallowStable(order.keys);
  const indexOf = useMemo(() => new Map(keys.map((key, index) => [key, index])), [keys]);
  const partKeys = useShallowStable(order.dividers);
  const parts = useMemo(() => new Set(partKeys), [partKeys]);
  // Diffed once per new keys array, against the keys the last commit read.
  const change = useMemo(
    // A part is known by this render's children, or by what the last commit and its mounts told.
    () =>
      diffTranscriptKeys(runtime.keys, keys, (key, prior) =>
        prior ? !isTranscriptMessage(runtime, key) : parts.has(key),
      ),
    [runtime, keys, parts],
  );
  return { keys, indexOf, parts, change };
}

/** The transcript's behaviour: everything but its markup. */
export function useTranscript({ items, renderAt, ...options }: TranscriptOptions): TranscriptModel {
  const strings = useText(chatStrings, commonStrings, contentStrings);
  const [runtime] = useState(createTranscriptRuntime);
  const { keys, indexOf, parts, change } = useTranscriptOrder(runtime, items);
  const announcer = useTranscriptAnnouncer(strings, options.isInert);
  const [ui, setUi] = useState(initialUi);
  const [range, setRange] = useState<WindowRange | null>(null);
  // A transcript that turns virtualized keeps every child through one commit, which measures them:
  // its window then starts from their true heights, and the reader's place holds.
  const [isWindowed, setWindowed] = useState(options.virtualized);
  const [, setRenders] = useState(0);
  const requestRender = useCallback(() => setRenders((count) => count + 1), []);
  const latest = useLatest<TranscriptSettings>({
    ...options,
    strings,
    announcer,
    setUi,
    setRange,
    setWindowed,
    requestRender,
  });
  const forced = collectForced(
    runtime,
    { keys, indexOf, parts },
    {
      arrivals: runtime.keys !== keys || runtime.parts !== parts ? change.arrivals : [],
      highlight: resolveMessageKey(runtime, options.highlightedMessageId),
    },
  );
  const mounted =
    options.virtualized && isWindowed
      ? selectMounted(indexOf, range ?? resolveTailRange(keys), forced)
      : null;
  const mountedItems = useShallowStable(
    mounted ? mounted.map((index) => requireDefined(keys[index])) : keys,
  );
  useCommit(runtime, latest, { keys, indexOf, parts, mountedItems, change });
  useObservers(runtime, latest, items.length === 0);
  useSelectedMessages(runtime, latest);
  return {
    runtime,
    items,
    renderAt,
    order: { keys, indexOf },
    mounted,
    ui,
    unreadCount: countUnread(runtime, { keys, indexOf, parts }, options.firstUnreadId),
    announcement: announcer.text,
    notice: announcer.notice,
    navigation: createNavigation(runtime, latest, options.onEscape),
    onScroll() {
      runtime.keeper.scrolled();
      syncWithScroll(runtime, latest.current);
      focusAfterPaging(runtime);
    },
    jumpToLatest() {
      runtime.unseen.clear();
      runtime.keeper.holdBottom();
      syncWithScroll(runtime, latest.current);
      const key = findLastMessageKey(runtime);
      (key === null ? null : runtime.registry.element(key))?.focus({ preventScroll: true });
    },
    jumpToUnread() {
      const key = resolveMessageKey(runtime, options.firstUnreadId);
      if (key !== undefined) focusMessage(runtime, latest.current, { key, align: 'start' });
    },
  };
}
