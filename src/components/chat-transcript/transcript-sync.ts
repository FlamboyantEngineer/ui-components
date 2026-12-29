import { getDeepActiveElement } from '../../utils/composed-focus.js';
import { isNode } from '../../utils/is-element.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { findLastVisible, isAtBottom, readOffset, readOffsetBox } from './transcript-geometry.js';
import {
  cancelPendingReports,
  resolveMessageKey,
  type TranscriptRuntime,
  type TranscriptSettings,
  type TranscriptUi,
} from './transcript-runtime.js';

/** How long the newest message in view must stay the newest before `onRead` hears of it. */
const readDelay = 500;
/** How long scrolling must pause after Page Up or Page Down before focus follows. */
const pageSettleDelay = 150;

/** A wheel event, as far as the transcript reads it. */
interface WheelInput {
  deltaY: number;
  target: EventTarget;
}

/** Whether at least half of an element, or of the view when the element is taller, is in view. */
function isMostlyVisible(
  { top, height }: ReturnType<typeof readOffsetBox>,
  viewport: HTMLElement,
): boolean {
  const visible = Math.min(top + height, viewport.clientHeight) - Math.max(top, 0);
  return visible > 0 && visible >= Math.min(height, viewport.clientHeight) / 2;
}

/** Whether the first unread message lies wholly above the view. */
function resolveUnreadAbove(runtime: TranscriptRuntime, firstUnreadId: string | undefined) {
  const viewport = runtime.viewport.current;
  const key = resolveMessageKey(runtime, firstUnreadId);
  const index = key === undefined ? undefined : runtime.indexOf.get(key);
  if (!viewport || key === undefined || index === undefined) return false;
  const element = runtime.registry.element(key);
  if (element) {
    const { top, height } = readOffsetBox(element, viewport);
    return top + height <= 0;
  }
  const snapshot = runtime.keeper.snapshot();
  const firstInView = snapshot ? runtime.indexOf.get(snapshot.key) : undefined;
  return firstInView !== undefined && index < firstInView;
}

/** Moves a virtualized transcript's window to where the reader is. */
function updateWindow(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const viewport = runtime.viewport.current;
  const feed = runtime.feed.current;
  if (!settings.virtualized || !viewport || !feed || !runtime.keys) return;
  const next = runtime.windowModel.range(viewport, feed, {
    keys: runtime.keys,
    indexOf: runtime.indexOf,
  });
  settings.setRange((current) => (isShallowEqual(current, next) ? current : next));
}

/** Shows or hides the jump button, its count and the unread bar. */
function updateUi(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const viewport = runtime.viewport.current;
  if (!viewport) return;
  // A glide to the reader's sent message is on its way to the end, not away from it.
  const isAway = !isAtBottom(viewport) && !runtime.keeper.isGliding();
  if (!isAway) runtime.unseen.clear();
  const next: TranscriptUi = {
    isAway,
    unseenCount: runtime.unseen.size,
    isUnreadAbove: resolveUnreadAbove(runtime, settings.firstUnreadId),
  };
  settings.setUi((current) => (isShallowEqual(current, next) ? current : next));
}

/** Asks for older messages once the reader is within a view's height of the top. */
function loadOlderNearTop(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const viewport = runtime.viewport.current;
  if (!viewport) return;
  if (viewport.scrollTop > viewport.clientHeight) {
    runtime.olderRequested = false;
    return;
  }
  if (!settings.hasOlder || settings.isLoadingOlder || runtime.olderRequested) return;
  if (!settings.onLoadOlder) return;
  runtime.olderRequested = true;
  settings.onLoadOlder();
}

/** Whether the page itself is out of sight, in a background tab or a minimized window. */
const isPageHidden = (runtime: TranscriptRuntime) =>
  runtime.viewport.current?.ownerDocument.visibilityState === 'hidden';

/** Notes a message the reader has seen; `onRead` hears of the newest once it settles. */
export function noteSeen(runtime: TranscriptRuntime, settings: TranscriptSettings, key: string) {
  const index = runtime.indexOf.get(key);
  const newest = runtime.readKey === null ? undefined : runtime.indexOf.get(runtime.readKey);
  if (
    settings.isInert ||
    !settings.onRead ||
    isPageHidden(runtime) ||
    index === undefined ||
    (newest !== undefined && index <= newest)
  )
    return;
  runtime.readKey = key;
  const onRead = settings.onRead;
  clearTimeout(runtime.timers.get('read'));
  runtime.timers.set(
    'read',
    setTimeout(() => {
      runtime.timers.delete('read');
      if (runtime.readKey === null || runtime.readKey === runtime.reportedKey) return;
      runtime.reportedKey = runtime.readKey;
      onRead(runtime.registry.idFor(runtime.readKey));
    }, readDelay),
  );
}

/** The newest message mostly in view, or `null` when the reader sees none. */
function findNewestInView(runtime: TranscriptRuntime): string | null {
  const viewport = runtime.viewport.current;
  const { keys, elements } = runtime.mounted;
  if (!viewport || viewport.clientHeight === 0) return null;
  for (let index = findLastVisible(elements, viewport); index >= 0; index -= 1) {
    const element = elements[index];
    const key = keys[index];
    if (!element || key === undefined) continue;
    const box = readOffsetBox(element, viewport);
    if (box.top + box.height <= 0) break;
    if (isMostlyVisible(box, viewport)) return key;
  }
  return null;
}

/** Notes the newest message mostly in view as seen. */
function noteNewestInView(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const key = findNewestInView(runtime);
  if (key !== null) noteSeen(runtime, settings, key);
}

/**
 * Tells `onViewChange` of the newest message the reader can see now, at once, whenever it changes:
 * none while the log is inert, the page hidden or a host hides the transcript.
 */
function reportView(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const onViewChange = settings.onViewChange;
  if (!onViewChange) return;
  const key = settings.isInert || isPageHidden(runtime) ? null : findNewestInView(runtime);
  if (key === runtime.viewedKey) return;
  runtime.viewedKey = key;
  onViewChange(key === null ? undefined : runtime.registry.idFor(key));
}

/** Tells `onViewChange` that the reader sees nothing, as the transcript hides or unmounts. */
export function reportViewGone(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  if (runtime.viewedKey === null) return;
  runtime.viewedKey = null;
  settings.onViewChange?.(undefined);
}

/** Brings everything that depends on the scroll position up to date. */
export function syncWithScroll(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  // A hidden transcript keeps its window, its buttons and its history for when it shows again.
  if (!runtime.keeper.isConcealed()) {
    updateWindow(runtime, settings);
    updateUi(runtime, settings);
    loadOlderNearTop(runtime, settings);
  }
  if (settings.isInert) {
    // An obscured message cannot finish a read delay, nor can a page key take back focus.
    cancelPendingReports(runtime);
  } else if (settings.onRead && !isPageHidden(runtime)) {
    noteNewestInView(runtime, settings);
  } else if (runtime.timers.has('read')) {
    clearTimeout(runtime.timers.get('read'));
    runtime.timers.delete('read');
    runtime.readKey = runtime.reportedKey;
  }
  reportView(runtime, settings);
}

/** Tells the scroll keeper of a wheel over the messages, not over what a host lays on them. */
export function noteWheel(runtime: TranscriptRuntime, { deltaY, target }: WheelInput) {
  if (isNode(target) && runtime.viewport.current?.contains(target)) runtime.keeper.wheeled(deltaY);
}

export function cancelPaging(runtime: TranscriptRuntime) {
  clearTimeout(runtime.timers.get('page'));
  runtime.timers.delete('page');
  runtime.pageRequest = null;
}

/** Start the delay even at an edge, where the browser may never emit a scroll event. */
export function beginPaging(runtime: TranscriptRuntime, source: HTMLElement) {
  const viewport = runtime.viewport.current;
  if (!viewport) return;
  runtime.pageRequest = { source, top: viewport.scrollTop };
  focusAfterPaging(runtime);
}

/** After Page Up or Page Down scrolled the view natively, focuses the message now at the top. */
export function focusAfterPaging(runtime: TranscriptRuntime) {
  const request = runtime.pageRequest;
  if (!request) return;
  clearTimeout(runtime.timers.get('page'));
  runtime.timers.set(
    'page',
    setTimeout(() => {
      runtime.timers.delete('page');
      runtime.pageRequest = null;
      const viewport = runtime.viewport.current;
      const snapshot = runtime.keeper.snapshot();
      if (!viewport || !snapshot || viewport.scrollTop === request.top) return;
      if (getDeepActiveElement(viewport.ownerDocument) !== request.source) return;
      const { keys, elements } = runtime.mounted;
      const index = keys.indexOf(snapshot.key);
      const next = elements[index + 1];
      // A message cut off at the top yields to the next one when that one starts in view.
      const cutOff =
        snapshot.offset < -1 && next && readOffset(next, viewport) < viewport.clientHeight;
      elements[cutOff ? index + 1 : index]?.focus({ preventScroll: true });
    }, pageSettleDelay),
  );
}
