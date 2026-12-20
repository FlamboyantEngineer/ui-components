import {
  findFirstVisible,
  isAtBottom,
  readOffset,
  resolveReveal,
  resolveTopAlignment,
  type RevealAlignment,
} from './transcript-geometry.js';
import { type ScrollGlide, startGlide } from './transcript-motion.js';
import { fitSpacer, resizeSpacer, trimSpacer } from './transcript-spacer.js';

/**
 * How far the scroll position may sit from where the keeper left it and still count as the
 * keeper's own, in pixels: under half a pixel is rounding, while a whole pixel is already a reader
 * scrolling slowly, one pixel an event, as a precision touchpad or a dragged scrollbar does.
 */
const ownScrollTolerance = 0.5;

/** Where the view is held: at the bottom, on the anchored message, or where the reader left it. */
type TranscriptHold = 'bottom' | 'anchor' | 'free';

/** The first message in view and how far below the viewport's top it sits. */
interface ScrollSnapshot {
  key: string;
  offset: number;
}

/** The elements the keeper measures, read when it needs them. */
export interface ScrollKeeperSources {
  viewport(): HTMLElement | null;
  spacer(): HTMLElement | null;
  element(key: string): HTMLElement | null;
  /** The mounted messages, oldest first. */
  mounted(): { keys: readonly string[]; elements: readonly HTMLElement[] };
}

interface ScrollKeeperOptions {
  /** Opts into lightweight scroller semantics. Returns whether to follow from the live edge. */
  canFollowLiveEnd?: (() => boolean) | undefined;
}

/** Keeps the transcript's scroll position where the reader expects it as content changes. */
export interface ScrollKeeper {
  hold(): TranscriptHold;
  /** Whether the view is gliding to the anchored message. */
  isGliding(): boolean;
  anchorKey(): string | null;
  /** The first message in view, as last read. */
  snapshot(): ScrollSnapshot | null;
  /** Re-applies the hold after the content or the viewport changed. */
  settle(): void;
  /** Reads the hold back from the scroll position after the reader or the keeper scrolled. */
  classify(): void;
  /**
   * Handles a scroll event. One that finds the view where the keeper last left it is the keeper's
   * own scroll, heard late: content may have grown since, so the hold is applied again rather than
   * read back from a view that no longer sits at the bottom. So is one that finds the view higher
   * while the hold is not free and the viewport has changed height since: the browser clamped the
   * position as the viewport grew for a moment, the composer below it shrinking, and the composer
   * grew again before the event arrived. Content that streams in never counts, so a reader who
   * scrolls up while a reply grows still stops the following. Any other is the reader's, or the host's, and
   * moves the hold.
   */
  scrolled(): void;
  /** Holds the view at the bottom, following new content. */
  holdBottom(): void;
  /** Lets the reader's position stand, even when it coincides with an edge. */
  release(): void;
  /**
   * Anchors a message at the top of the view while what follows it fills in below. With `glide`,
   * the view travels there over a few hundred milliseconds instead of jumping.
   */
  anchor(key: string | null, options?: { glide?: boolean }): void;
  /** Scrolls an element into view and holds the view where that leaves it. */
  reveal(element: Element, align: RevealAlignment): void;
  /** Starts over at the bottom, for another conversation. */
  reset(): void;
}

function readSnapshot(sources: ScrollKeeperSources, viewport: HTMLElement): ScrollSnapshot | null {
  const { keys, elements } = sources.mounted();
  const index = findFirstVisible(elements, viewport);
  const key = keys[index];
  const element = elements[index];
  return key === undefined || !element ? null : { key, offset: readOffset(element, viewport) };
}

/**
 * Where the scroll position holds the view: on the anchored message, at the bottom, or free. A
 * view at both the anchor and the bottom, as while a short reply fills in below the anchor, keeps
 * the anchor only while it still holds there: a reader who came back to the bottom, by scrolling or
 * Jump to latest, follows the latest message from then on.
 */
function resolveHold(
  sources: ScrollKeeperSources,
  viewport: HTMLElement,
  { anchorKey, hold, known }: KeeperPosition,
): TranscriptHold {
  const element = anchorKey === null ? null : sources.element(anchorKey);
  const isAtEnd = followsBottom(viewport, known);
  const isAtAnchor =
    element !== null &&
    Math.abs(resolveTopAlignment(element, viewport) - viewport.scrollTop) < ownScrollTolerance;
  if (isAtAnchor && (hold === 'anchor' || !isAtEnd)) return 'anchor';
  return isAtEnd ? 'bottom' : 'free';
}

/**
 * Whether the scroll position moved because the browser clamped it to a scroll range that shrank,
 * as when the viewport or the content resizes, rather than because the reader scrolled: it moved
 * up, only as far as the new bottom, and the range now ends above where the keeper left the view.
 * A reader's first step up from the bottom, a pixel on a slow frame of keyboard scrolling, also
 * stops within a pixel of the bottom, but the range still reaches where the view was.
 */
function isClamped(viewport: HTMLElement, known: number): boolean {
  const end = viewport.scrollHeight - viewport.clientHeight;
  return viewport.scrollTop < known && end <= known - ownScrollTolerance && isAtBottom(viewport);
}

/** Scrolls so the message that was first in view sits where it was. */
function restoreSnapshot(
  sources: ScrollKeeperSources,
  viewport: HTMLElement,
  snapshot: ScrollSnapshot | null,
) {
  const element = snapshot ? sources.element(snapshot.key) : null;
  if (!snapshot || !element) return;
  const delta = readOffset(element, viewport) - snapshot.offset;
  if (Math.abs(delta) >= 0.5) viewport.scrollTop += delta;
}

interface KeeperPosition {
  hold: TranscriptHold;
  anchorKey: string | null;
  snapshot: ScrollSnapshot | null;
  anchorReserve: number | null;
  /** Where the keeper last left the viewport, to distinguish late events from reader movement. */
  known: number | null;
  knownHeight: number;
  /** The glide towards the anchored message, while it runs. */
  glide: ScrollGlide | null;
}

function initialPosition(): KeeperPosition {
  return {
    hold: 'bottom',
    anchorKey: null,
    snapshot: null,
    anchorReserve: null,
    known: null,
    knownHeight: 0,
    glide: null,
  };
}

function remember(position: KeeperPosition, viewport: HTMLElement) {
  position.known = viewport.scrollTop;
  position.knownHeight = viewport.clientHeight;
}

/** A rounded endpoint can still be the bottom. Moving up from it deliberately releases the hold. */
function followsBottom(viewport: HTMLElement, known: number | null) {
  if (known !== null && known - viewport.scrollTop >= ownScrollTolerance) {
    return isClamped(viewport, known);
  }
  return isAtBottom(viewport);
}

/**
 * Whether a view held at the bottom only lost the last pixel of its range to layout: content
 * that shrinks by a fraction of a pixel lowers the furthest scroll position without changing the
 * rounded `scrollHeight`, so `isClamped` cannot see it. A reader's own step arrives with its scroll
 * event, which `scrolled` reads back instead.
 */
function isRoundedEndShift(position: KeeperPosition, viewport: HTMLElement, known: number) {
  const drop = known - viewport.scrollTop;
  return position.hold === 'bottom' && drop > 0 && drop <= 1 && isAtBottom(viewport);
}

function classifyPosition(
  position: KeeperPosition,
  sources: ScrollKeeperSources,
  canFollowLiveEnd: ScrollKeeperOptions['canFollowLiveEnd'],
) {
  const viewport = sources.viewport();
  if (!viewport) return;
  // Whoever moved the view, it was not the glide: the reader's place wins.
  position.glide?.cancel();
  position.glide = null;
  position.hold = canFollowLiveEnd
    ? canFollowLiveEnd() && followsBottom(viewport, position.known)
      ? 'bottom'
      : 'free'
    : resolveHold(sources, viewport, position);
  if (position.hold !== 'anchor') trimSpacer(sources, viewport);
  position.snapshot = readSnapshot(sources, viewport);
  remember(position, viewport);
}

function updateAnchorReserve(
  position: KeeperPosition,
  reserve: number,
  canFollowLiveEnd: ScrollKeeperOptions['canFollowLiveEnd'],
) {
  // Once the reply fills the space below the anchored message, the view follows it down. The first
  // settle shows the prompt even if the turn already fills the viewport.
  if (
    (canFollowLiveEnd?.() ?? true) &&
    position.anchorReserve !== null &&
    reserve <= 0 &&
    reserve < position.anchorReserve
  ) {
    position.hold = 'bottom';
    position.anchorKey = null;
  }
  position.anchorReserve = reserve;
}

/** Scrolls to where the hold says: the bottom, the anchor at `anchorTop`, or the reader's place. */
function applyHold(
  position: KeeperPosition,
  sources: ScrollKeeperSources,
  anchorTop: number | null,
) {
  const viewport = sources.viewport();
  if (!viewport) return;
  // A running glide owns the position until it arrives, at the anchor or the end it hands over to.
  const isGliding = position.glide?.isRunning() ?? false;
  if (position.hold === 'bottom') {
    trimSpacer(sources, viewport);
    if (!isGliding) viewport.scrollTop = viewport.scrollHeight;
  } else if (position.hold === 'anchor' && anchorTop !== null) {
    if (!isGliding) viewport.scrollTop = anchorTop;
  } else {
    restoreSnapshot(sources, viewport, position.snapshot);
    trimSpacer(sources, viewport);
  }
}

function settlePosition(
  position: KeeperPosition,
  sources: ScrollKeeperSources,
  canFollowLiveEnd: ScrollKeeperOptions['canFollowLiveEnd'],
) {
  const viewport = sources.viewport();
  if (!viewport) return;
  const { known } = position;
  // A reader who scrolled before their event arrived owns the position. A clamp is layout.
  if (
    known !== null &&
    Math.abs(viewport.scrollTop - known) >= ownScrollTolerance &&
    !isClamped(viewport, known) &&
    !isRoundedEndShift(position, viewport, known)
  ) {
    classifyPosition(position, sources, canFollowLiveEnd);
  }
  const anchor =
    position.hold === 'anchor' ? fitSpacer(sources, viewport, position.anchorKey) : null;
  if (anchor) updateAnchorReserve(position, anchor.reserve, canFollowLiveEnd);
  applyHold(position, sources, anchor?.top ?? null);
  const next = readSnapshot(sources, viewport);
  // Keep the original offset so individually subpixel shifts cannot accumulate.
  if (position.hold !== 'free' || !next || next.key !== position.snapshot?.key) {
    position.snapshot = next;
  }
  remember(position, viewport);
}

/**
 * Glides the view to the anchored message. Each frame first checks that the view is where the last
 * frame left it: a reader who scrolled meanwhile stops the glide and keeps their place.
 */
function glideToAnchor(
  {
    position,
    sources,
    settle,
  }: { position: KeeperPosition; sources: ScrollKeeperSources; settle: () => void },
  viewport: HTMLElement,
): ScrollGlide {
  fitSpacer(sources, viewport, position.anchorKey);
  return startGlide(viewport, {
    target() {
      // A reply that filled the space during the glide hands over to following it.
      if (position.hold === 'bottom') return viewport.scrollHeight - viewport.clientHeight;
      if (position.hold !== 'anchor') return null;
      return fitSpacer(sources, viewport, position.anchorKey)?.top ?? null;
    },
    step(top) {
      const { known } = position;
      if (known !== null && Math.abs(viewport.scrollTop - known) >= ownScrollTolerance + 0.5) {
        return false;
      }
      viewport.scrollTop = top;
      remember(position, viewport);
      return true;
    },
    done() {
      position.glide = null;
      settle();
    },
  });
}

/** Holds the latest edge, a turn anchor, or the first visible message as the transcript changes. */
export function createScrollKeeper(
  sources: ScrollKeeperSources,
  { canFollowLiveEnd }: ScrollKeeperOptions = {},
): ScrollKeeper {
  let position = initialPosition();
  const classify = () => classifyPosition(position, sources, canFollowLiveEnd);
  const settle = () => settlePosition(position, sources, canFollowLiveEnd);

  return {
    hold: () => position.hold,
    isGliding: () => position.glide?.isRunning() ?? false,
    anchorKey: () => position.anchorKey,
    snapshot: () => position.snapshot,
    settle,
    classify,
    scrolled() {
      const viewport = sources.viewport();
      const { known, knownHeight, hold } = position;
      if (!viewport || known === null) return classify();
      const top = viewport.scrollTop;
      if (
        !canFollowLiveEnd &&
        top < known &&
        hold !== 'free' &&
        viewport.clientHeight !== knownHeight
      )
        position.known = top;
      if (
        Math.abs(top - (position.known ?? top)) < ownScrollTolerance ||
        (canFollowLiveEnd && isClamped(viewport, known))
      )
        settle();
      else classify();
    },
    holdBottom() {
      position.hold = 'bottom';
      settle();
    },
    release() {
      const viewport = sources.viewport();
      if (!viewport) return;
      position.hold = 'free';
      position.snapshot = readSnapshot(sources, viewport);
      remember(position, viewport);
    },
    anchor(key, { glide = false } = {}) {
      position.glide?.cancel();
      position.glide = null;
      position.anchorKey = key;
      position.anchorReserve = null;
      if (key !== null) position.hold = 'anchor';
      else if (position.hold === 'anchor') position.hold = 'bottom';
      if (key === null) resizeSpacer(sources, 0);
      const viewport = sources.viewport();
      if (key !== null && glide && viewport) {
        position.glide = glideToAnchor({ position, sources, settle }, viewport);
      }
      settle();
    },
    reveal(element, align) {
      const viewport = sources.viewport();
      if (!viewport) return;
      viewport.scrollTop = resolveReveal(element, viewport, align);
      classify();
    },
    reset() {
      position.glide?.cancel();
      position = initialPosition();
      resizeSpacer(sources, 0);
    },
  };
}
