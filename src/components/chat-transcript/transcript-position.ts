// Where a transcript's scroll keeper holds the view, and what it remembers of it.

import { findFirstVisible, readOffset } from './transcript-geometry.js';
import type { ScrollGlide } from './transcript-motion.js';

/**
 * How far the scroll position may sit from where the keeper left it and still count as the
 * keeper's own, in pixels: under half a pixel is rounding, while a whole pixel is already a reader
 * scrolling slowly, one pixel an event, as a precision touchpad or a dragged scrollbar does.
 */
export const ownScrollTolerance = 0.5;

/** Where the view is held: at the bottom, on the anchored message, or where the reader left it. */
export type TranscriptHold = 'bottom' | 'anchor' | 'free';

/** The first message in view and how far below the viewport's top it sits. */
export interface ScrollSnapshot {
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

export interface KeeperPosition {
  hold: TranscriptHold;
  anchorKey: string | null;
  snapshot: ScrollSnapshot | null;
  anchorReserve: number | null;
  /** Where the keeper last left the viewport, to distinguish late events from reader movement. */
  known: number | null;
  knownHeight: number;
  /** The content or the viewport changed while the view drew nothing, so the hold is still to apply. */
  isStale: boolean;
  /** The glide towards the anchored message, while it runs. */
  glide: ScrollGlide | null;
  /** Where the anchored message's top was when the glide last read it. */
  glideTop: number | null;
  /** The last wheel went down, and no scroll event has come since. */
  isWheelingDown: boolean;
}

export function initialPosition(): KeeperPosition {
  return {
    hold: 'bottom',
    anchorKey: null,
    snapshot: null,
    anchorReserve: null,
    known: null,
    knownHeight: 0,
    isStale: false,
    glide: null,
    glideTop: null,
    isWheelingDown: false,
  };
}

export function remember(position: KeeperPosition, viewport: HTMLElement) {
  position.known = viewport.scrollTop;
  position.knownHeight = viewport.clientHeight;
}

/**
 * Whether a view that was drawn draws nothing now: a host hid the tab, pane or route around it. Its
 * boxes and scroll position all read 0 then, which says nothing of the reader's place. A view that
 * was never drawn has no place to keep.
 */
export function isConcealed(position: KeeperPosition, viewport: HTMLElement): boolean {
  return position.knownHeight > 0 && viewport.clientHeight === 0;
}

/** The first message in view, or `null` when none is. */
export function readSnapshot(
  sources: ScrollKeeperSources,
  viewport: HTMLElement,
): ScrollSnapshot | null {
  const { keys, elements } = sources.mounted();
  const index = findFirstVisible(elements, viewport);
  const key = keys[index];
  const element = elements[index];
  return key === undefined || !element ? null : { key, offset: readOffset(element, viewport) };
}

/** Leaves the view to the reader, where it stands. */
export function releasePosition(
  position: KeeperPosition,
  sources: ScrollKeeperSources,
  viewport: HTMLElement,
) {
  position.hold = 'free';
  if (isConcealed(position, viewport)) return;
  position.snapshot = readSnapshot(sources, viewport);
  remember(position, viewport);
}
