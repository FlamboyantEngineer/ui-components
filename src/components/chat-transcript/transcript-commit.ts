import { containsFocus, getDeepActiveElement } from '../../utils/composed-focus.js';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import { readOffset } from './transcript-geometry.js';
import type { TranscriptChange } from './transcript-items.js';
import type { TranscriptMessageEntry } from './transcript-registry.js';
import {
  isTranscriptMessage,
  readMessageText,
  resolveMessageKey,
  type RevealTarget,
  type TranscriptRuntime,
  type TranscriptSettings,
} from './transcript-runtime.js';
import { syncWithScroll } from './transcript-sync.js';

/** Announces a message that arrived, or that finished streaming. */
function announceMessage(runtime: TranscriptRuntime, settings: TranscriptSettings, key: string) {
  const entry = runtime.registry.entry(key);
  if (!entry || entry.error !== undefined || entry.isQuiet) return;
  settings.announcer.message({
    author: entry.authorName ?? null,
    text: entry.summary ?? readMessageText(runtime, key),
  });
}

/** Remembers whether a reply runs at this commit, for the arrivals of the next. */
export function rememberReplying(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  runtime.wasReplying = settings.isReplying;
}

/**
 * Whether the sent message `key` steers: it went into a reply that runs on after it, or the last
 * reply before it was stopped, as a steer that sends a new turn stops it.
 */
function isSteer(runtime: TranscriptRuntime, key: string): boolean {
  if (runtime.registry.entry(key)?.isSteer) return true;
  const keys = runtime.keys ?? [];
  for (let index = (runtime.indexOf.get(key) ?? 0) - 1; index >= 0; index -= 1) {
    const entry = runtime.registry.entry(keys[index] ?? '');
    if (entry && entry.origin !== 'sent') return entry.status === 'cancelled';
  }
  return false;
}

/**
 * Reads how the keys changed once the new messages registered. A conversation whose only message,
 * the one the reader just sent, comes back under another id shares no key with the one before it.
 * Only a host that names its conversation tells that apart from another one that starts with a sent
 * message, so without a name every message is new and the conversation starts over.
 */
export function resolveChange(
  runtime: TranscriptRuntime,
  settings: TranscriptSettings,
  change: TranscriptChange,
): TranscriptChange {
  const [only, ...others] = runtime.messageKeys;
  if (!change.isReset || !settings.isNamed || only === undefined || others.length > 0)
    return change;
  const arrivals = (runtime.keys ?? []).filter((key) => isTranscriptMessage(runtime, key));
  const first = runtime.registry.entry(arrivals[0] ?? '');
  if (only !== runtime.sentKey || first?.origin !== 'sent') return change;
  return { isReset: false, arrivals, older: [] };
}

/**
 * Knows the reader's last sent message again when the host replaced its key, as when the server's
 * id takes the place of a temporary one: a sent message stands where it stood, with no fewer
 * messages after it. The hold moves on to the new key, and what is left are the true arrivals.
 */
export function adoptReplacedKey(
  runtime: TranscriptRuntime,
  previous: readonly string[],
  arrivals: readonly string[],
): readonly string[] {
  const { sentKey, positions, messageKeys } = runtime;
  if (sentKey === null || positions.has(sentKey)) return arrivals;
  runtime.sentKey = null;
  const index = previous.indexOf(sentKey);
  const before = previous[index - 1];
  const place = before === undefined ? 0 : (positions.get(before) ?? messageKeys.length);
  const key = messageKeys[place];
  if (index === -1 || key === undefined || !arrivals.includes(key)) return arrivals;
  if (runtime.registry.entry(key)?.origin !== 'sent') return arrivals;
  if (messageKeys.length - place < previous.length - index) return arrivals;
  runtime.sentKey = key;
  runtime.keeper.rename(sentKey, key);
  return arrivals.filter((arrival) => arrival !== key);
}

/**
 * Handles what arrived: the reader's own message brings the view to it (anchored at the top in
 * anchor mode, else following the bottom); messages from others are announced, a streaming one
 * once it completes, and a failed one by its error. Returns whether it settled the scroll position.
 */
export function applyArrivals(
  runtime: TranscriptRuntime,
  settings: TranscriptSettings,
  arrivals: readonly string[],
): boolean {
  let sent: string | null = null;
  for (const key of arrivals) {
    const entry = runtime.registry.entry(key);
    if (!entry) continue;
    if (entry.error !== undefined) settings.announcer.notice(entry.error);
    // A message said or heard in a voice session is no news to the reader, and no reason to move.
    if (entry.isQuiet) continue;
    if (entry.origin === 'sent') sent = key;
    else if (entry.status === 'streaming') {
      runtime.streaming.add(key);
      if (entry.summary && entry.error === undefined) settings.announcer.notice(entry.summary);
    } else if (entry.status === 'complete') announceMessage(runtime, settings, key);
  }
  if (sent === null) return false;
  runtime.sentKey = sent;
  runtime.unseen.clear();
  // A steer, sent while a reply ran and cutting it short, keeps the view where it is. A message
  // sent to an idle chat, or a queued one going out once the reply finished, glides to the top.
  if (settings.scrollMode === 'anchor') {
    if (runtime.wasReplying && isSteer(runtime, sent)) return false;
    runtime.keeper.anchor(sent, { glide: true });
  } else runtime.keeper.holdBottom();
  return true;
}

/**
 * Handles what a message registers: a failure while it is mounted is announced by its error, and
 * a streaming arrival that ended is announced if it completed. Returns whether a streaming
 * arrival ended. A message that mounts already failed (nothing registered before), as history
 * and a virtualized transcript's mounts do, announces nothing here.
 */
export function noteMessageChange(
  runtime: TranscriptRuntime,
  settings: TranscriptSettings,
  { key, previous }: { key: string; previous: TranscriptMessageEntry | undefined },
): boolean {
  const entry = runtime.registry.entry(key);
  if (!entry) return false;
  const hasNewError = previous !== undefined && previous.error !== entry.error;
  if (entry.error !== undefined && hasNewError) settings.announcer.notice(entry.error);
  if (!runtime.streaming.has(key)) return false;
  if (entry.status === 'streaming') {
    if (entry.summary && previous?.summary !== entry.summary && entry.error === undefined)
      settings.announcer.notice(entry.summary);
    return false;
  }
  runtime.streaming.delete(key);
  if (entry.status === 'complete') announceMessage(runtime, settings, key);
  return true;
}

/** Counts the messages from others that arrived below the view. */
export function countUnseen(runtime: TranscriptRuntime, arrivals: readonly string[]) {
  const viewport = runtime.viewport.current;
  // A reply that arrives below the anchored message fills the space kept for it in view.
  if (!viewport || runtime.keeper.hold() === 'anchor') return;
  for (const key of arrivals) {
    const entry = runtime.registry.entry(key);
    if (!entry || entry.origin === 'sent') continue;
    const element = runtime.registry.element(key);
    if (!element || readOffset(element, viewport) >= viewport.clientHeight) runtime.unseen.add(key);
  }
}

/** Announces loading older messages, and how many arrived once they do. */
export function noteOlder(
  runtime: TranscriptRuntime,
  settings: TranscriptSettings,
  older: readonly string[],
) {
  const { isLoadingOlder, announcer, strings } = settings;
  if (isLoadingOlder && !runtime.wasLoadingOlder) announcer.notice(strings.loadingOlderMessages);
  if (!isLoadingOlder && runtime.wasLoadingOlder) runtime.olderRequested = false;
  runtime.wasLoadingOlder = isLoadingOlder;
  if (older.length === 0) return;
  const count = older.filter((key) => isTranscriptMessage(runtime, key)).length;
  if (count === 0) return;
  runtime.olderRequested = false;
  announcer.notice(strings.olderMessagesLoaded(count));
}

/** The element to bring to the top for a message: a separator right before it comes along. */
function resolveRevealTarget(runtime: TranscriptRuntime, element: HTMLElement) {
  const previous = element.previousElementSibling;
  const isPart =
    isHTMLElement(previous) &&
    runtime.registry.keyOf(previous) === undefined &&
    !runtime.windowModel.isSpacer(previous);
  return isPart ? previous : element;
}

/**
 * Brings a message into view and focuses it. A message the virtualized window left unmounted
 * mounts first, then comes into view after that commit.
 */
export function focusMessage(
  runtime: TranscriptRuntime,
  settings: TranscriptSettings,
  target: RevealTarget,
) {
  const element = runtime.registry.element(target.key);
  if (!element) {
    runtime.pendingFocus = target;
    settings.requestRender();
    return;
  }
  runtime.pendingFocus = null;
  const revealed = target.align === 'start' ? resolveRevealTarget(runtime, element) : element;
  runtime.keeper.reveal(revealed, target.align);
  if (target.focus !== false) element.focus({ preventScroll: true });
  syncWithScroll(runtime, settings);
}

/** Whether focus may move to a message: not while the reader types in a field outside. */
function isFocusFree(runtime: TranscriptRuntime) {
  const viewport = runtime.viewport.current;
  if (containsFocus(viewport)) return true;
  const active = getDeepActiveElement(getOwnerDocument(viewport));
  return !isEditableTarget(active);
}

/**
 * Scrolls to a newly highlighted message once it is among the children, and focuses it unless the
 * reader is typing in a field outside the transcript, such as a find box.
 */
export function applyHighlight(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const key = resolveMessageKey(runtime, settings.highlightedMessageId) ?? null;
  if (key === runtime.handledHighlight) return;
  if (key === null) {
    runtime.handledHighlight = null;
    return;
  }
  if (!runtime.indexOf.has(key)) return;
  runtime.handledHighlight = key;
  focusMessage(runtime, settings, { key, align: 'center', focus: isFocusFree(runtime) });
}
