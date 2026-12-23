'use client';

// The open state of a hover card: React Aria's tooltip state, with its open and close delays, its
// warm-up (right after a card closes, a neighbouring one opens at once) and one open card at a time,
// but kept apart from React Aria's registry of tooltips. In that registry a card closes when a
// tooltip inside it opens, and reopening the card closes that tooltip.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOverlayTriggerState } from '../primitives/index.js';
import { startTimer } from './start-timer.js';
import { useLatest } from './use-latest.js';

/** The shape of React Aria's `TooltipTriggerState`, which `usePreviewTrigger` drives. */
export interface PreviewState {
  readonly isOpen: boolean;
  /** Whether it opens or closes without an animation, as when one card replaces another. */
  readonly shouldSkipAnimation: boolean;
  /** Whether this is the last open preview, including a controlled opening. */
  isCurrent(): boolean;
  /** Opens after the delay (at once right after a card closed, or when `immediate`). */
  open(immediate?: boolean): void;
  /** Closes after the close delay, or at once when `immediate`. */
  close(immediate?: boolean): void;
}

export interface PreviewStateOptions {
  isOpen?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((isOpen: boolean) => void) | undefined;
  /** Milliseconds before it opens. */
  delay: number;
  /** Milliseconds before it closes. */
  closeDelay: number;
}

/** How long after a card closes the next one still opens at once, at the least. */
const minCooldown = 500;

/** The open cards, each with the function that closes it at once. */
const openCards = new Map<WeakKey, () => void>();
let isWarm = false;
let cooldown: ReturnType<typeof setTimeout> | null = null;

function warmUp() {
  isWarm = true;
  if (cooldown) clearTimeout(cooldown);
  cooldown = null;
}

function coolDown(closeDelay: number) {
  if (cooldown) clearTimeout(cooldown);
  cooldown = setTimeout(
    () => {
      cooldown = null;
      isWarm = false;
    },
    // A card that never closes by itself leaves no moment to measure from.
    closeDelay === Infinity ? minCooldown : Math.max(minCooldown, closeDelay),
  );
}

function release(card: WeakKey, closeDelay: number) {
  if (openCards.delete(card) && openCards.size === 0) coolDown(closeDelay);
}

export function usePreviewState({
  delay,
  closeDelay,
  ...openState
}: PreviewStateOptions): PreviewState {
  const overlay = useOverlayTriggerState(openState);
  const [isInstant, setInstant] = useState(false);
  const [card] = useState(() => ({}));
  const latestRef = useLatest({ overlay, delay, closeDelay });
  const releaseCard = useCallback(
    () => release(card, latestRef.current.closeDelay),
    [card, latestRef],
  );
  const timer = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      timer.current?.();
      releaseCard();
    },
    [releaseCard],
  );
  const { isOpen } = overlay;
  const cancel = useCallback(() => {
    timer.current?.();
    timer.current = null;
  }, []);
  const hide = useCallback(
    (instant: boolean) => {
      cancel();
      releaseCard();
      // A card that opened without an animation leaves without one too: flipping the flag while it
      // leaves would stall its exit.
      if (instant) setInstant(true);
      latestRef.current.overlay.close();
    },
    [cancel, releaseCard, latestRef],
  );
  // What another card calls to close this one as it opens: at once, without an exit animation.
  const closeNow = useCallback(() => hide(true), [hide]);
  const state = useMemo<PreviewState>(() => {
    const show = (instant: boolean) => {
      cancel();
      for (const [other, closeOther] of openCards) if (other !== card) closeOther();
      openCards.set(card, closeNow);
      setInstant(instant);
      warmUp();
      latestRef.current.overlay.open();
    };
    const schedule = (wait: number, run: () => void) => {
      cancel();
      if (wait <= 0) return run();
      timer.current = startTimer(wait, () => {
        timer.current = null;
        run();
      });
    };
    return {
      isOpen,
      shouldSkipAnimation: isInstant,
      isCurrent: () => Array.from(openCards.keys()).at(-1) === card,
      open(immediate) {
        if (isOpen) return cancel();
        const wait = latestRef.current.delay;
        if (immediate || (isWarm && wait !== Infinity)) return show(isWarm && !immediate);
        schedule(wait, () => show(false));
      },
      close(immediate) {
        if (!isOpen) return cancel();
        schedule(immediate ? 0 : latestRef.current.closeDelay, () => hide(false));
      },
    };
  }, [isOpen, isInstant, card, latestRef, cancel, hide, closeNow]);
  // One entry per opening, a controlled one too, in the order the cards opened: a render of an
  // open card leaves its place.
  useEffect(() => {
    if (!isOpen) return;
    openCards.set(card, closeNow);
    warmUp();
    return () => {
      releaseCard();
    };
  }, [isOpen, card, closeNow, releaseCard]);
  return state;
}
