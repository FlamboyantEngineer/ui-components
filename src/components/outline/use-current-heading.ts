'use client';

// Which heading an outline marks as current: the caller's, scroll tracking's or a followed
// entry's (specs/OUTLINE.md, UIC-OUTLINE-2.1, 2.2).

import { type RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { useLatest } from '../../utils/use-latest.js';
import { resolveScrollSpy, useScrollSpy } from '../scroll-region/scroll-region.js';
import type { OutlineEntry } from './outline-tree.js';

/** Why a heading became current: scroll tracking, or an entry the reader followed. */
export interface OutlineCurrentChange {
  reason: 'scroll' | 'follow';
}

/** The props the current heading follows. */
interface CurrentHeadingProps {
  currentKey?: string | null | undefined;
  defaultCurrentKey?: string | null | undefined;
  onCurrentKeyChange?: ((id: string, details: OutlineCurrentChange) => void) | undefined;
  viewportRef?: RefObject<HTMLElement | null> | undefined;
  trackingOffset?: number | undefined;
}

const noViewport: RefObject<HTMLElement | null> = { current: null };

/** Where the hold after a followed entry stands. */
type FollowHold =
  | { phase: 'moving' }
  /** The reveal scroll ended with `id` at the tracking line: that reading is the reveal's own. */
  | { phase: 'settled'; id: string | undefined };

const gestures = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** How long the viewport stays still before a reveal scroll counts as ended without `scrollend`. */
const REVEAL_IDLE_MS = 150;

/**
 * Holds tracked changes back after the reader follows an entry: the outline's own reveal scroll,
 * which near the document's end may leave an earlier heading at the top, must not move the mark.
 * While the reveal scrolls nothing moves it; once it ends (`scrollend`, or the viewport still for a
 * moment), the heading tracking reads there is the reveal's and is ignored too. Any other reading
 * (the reader or the host scrolls on), or a scroll gesture of the reader's, ends the hold.
 */
function useFollowHold(
  viewportRef: RefObject<HTMLElement | null> | undefined,
  spy: { ids: readonly string[]; offset: number | undefined },
) {
  const hold = useRef<FollowHold | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const latestSpy = useLatest(spy);
  // A hidden outline also forgets the hold, which nothing would end once it shows again.
  useEffect(
    () => () => {
      stop.current?.();
      hold.current = null;
    },
    [],
  );
  const start = () => {
    stop.current?.();
    const viewport = viewportRef?.current;
    const view = viewport?.ownerDocument.defaultView;
    if (!viewport || !view) return;
    hold.current = { phase: 'moving' };
    let timer = 0;
    const settle = () => {
      cleanup();
      hold.current = { phase: 'settled', id: resolveScrollSpy(viewport, latestSpy.current) };
    };
    const onScroll = () => {
      view.clearTimeout(timer);
      timer = view.setTimeout(settle, REVEAL_IDLE_MS);
    };
    const release = () => {
      cleanup();
      hold.current = null;
    };
    function cleanup() {
      view?.clearTimeout(timer);
      viewport?.removeEventListener('scroll', onScroll);
      viewport?.removeEventListener('scrollend', settle);
      for (const type of gestures) viewport?.removeEventListener(type, release, true);
      stop.current = null;
    }
    viewport.addEventListener('scroll', onScroll, { passive: true });
    viewport.addEventListener('scrollend', settle);
    for (const type of gestures) viewport.addEventListener(type, release, true);
    timer = view.setTimeout(settle, REVEAL_IDLE_MS);
    stop.current = cleanup;
  };
  /** Whether a tracked reading belongs to the reveal and must not move the mark. */
  const isHeld = (tracked: string) => {
    const current = hold.current;
    if (current === null) return false;
    if (current.phase === 'moving' || current.id === tracked) return true;
    hold.current = null;
    return false;
  };
  return { start, isHeld };
}

/**
 * The current heading: controlled by `currentKey`, or held by the outline from
 * `defaultCurrentKey`. The heading the viewport's scroll position reaches and an entry the reader
 * follows make a heading current, reported through `onCurrentKeyChange`; a controlled outline
 * shows them once the host passes them back. The heading tracking finds as the outline mounts is
 * a baseline: reported to nobody, and shown only when no starting key was given. A followed entry
 * stays current until the reader scrolls on.
 */
export function useCurrentHeading(entries: readonly OutlineEntry[], props: CurrentHeadingProps) {
  const { viewportRef, trackingOffset, onCurrentKeyChange } = props;
  const ids = useMemo(() => entries.map((entry) => entry.heading.id), [entries]);
  const tracked = useScrollSpy(viewportRef ?? noViewport, { ids, offset: trackingOffset });
  const reason = useRef<OutlineCurrentChange['reason'] | null>(null);
  const [current, setCurrent] = useControllableState<string | null>(
    props.currentKey,
    props.defaultCurrentKey ?? null,
    (next) => {
      if (next !== null && reason.current) onCurrentKeyChange?.(next, { reason: reason.current });
    },
  );
  const latestSet = useLatest(setCurrent);
  const hasStart = props.currentKey !== undefined || (props.defaultCurrentKey ?? null) !== null;
  const latestHasStart = useLatest(hasStart);
  const baseline = useRef<string | undefined>(undefined);
  const follow = useFollowHold(viewportRef, { ids, offset: trackingOffset });
  const latestIsHeld = useLatest(follow.isHeld);
  const set = useCallback(
    (next: string, why: OutlineCurrentChange['reason'] | null) => {
      reason.current = why;
      latestSet.current(next);
      reason.current = null;
    },
    [latestSet],
  );
  useEffect(() => {
    if (tracked === undefined) return;
    if (baseline.current === undefined) {
      // The first reading: shown when nothing else was asked for, reported to nobody.
      baseline.current = tracked;
      if (!latestHasStart.current) set(tracked, null);
      return;
    }
    if (!latestIsHeld.current(tracked)) set(tracked, 'scroll');
  }, [tracked, set, latestHasStart, latestIsHeld]);
  const ancestors = entries.find((entry) => entry.heading.id === current)?.ancestors ?? [];
  return {
    current,
    follow: (id: string) => {
      follow.start();
      set(id, 'follow');
    },
    currentAncestors: new Set(ancestors),
  };
}
