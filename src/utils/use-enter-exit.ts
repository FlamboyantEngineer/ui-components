'use client';

import { type RefObject, useLayoutEffect, useState } from 'react';
import { listAnimations } from './list-animations.js';
import { getOwnerWindow } from './owner-window.js';
import { waitForAnimations } from './wait-for-animations.js';

export interface EnterExitOptions {
  /**
   * Read the enter animations a frame after the element enters, not before it paints, so entering
   * forces no style pass. The element keeps `data-entering` for that frame even without animations.
   */
  readsEnterLater?: boolean | undefined;
}

/** Where an element is in its life: entering and exiting last while its animations run. */
type EnterExitPhase = 'closed' | 'entering' | 'open' | 'exiting';

export interface EnterExitState {
  /** Render the element: true while open and through its exit animations. */
  isMounted: boolean;
  /** The element has just appeared and its enter animations are running; publish `data-entering`. */
  isEntering: boolean;
  /** The element is closing and its exit animations are running; publish `data-exiting`. */
  isExiting: boolean;
}

function resolvePhase(phase: EnterExitPhase, isOpen: boolean): EnterExitPhase {
  if (isOpen) return phase === 'closed' ? 'entering' : phase === 'exiting' ? 'open' : phase;
  return phase === 'entering' || phase === 'open' ? 'exiting' : phase;
}

/**
 * Keeps an element mounted through its exit and reports when it is entering or exiting, so a
 * stylesheet can animate `data-entering` and `data-exiting` as it does for React Aria overlays.
 * Each phase lasts until the element's finite, unpaused animations and transitions finish or are
 * cancelled. With none, it ends before the browser paints.
 */
export function useEnterExit(
  ref: RefObject<Element | null>,
  isOpen: boolean,
  { readsEnterLater = false }: EnterExitOptions = {},
): EnterExitState {
  const [phase, setPhase] = useState<EnterExitPhase>(isOpen ? 'entering' : 'closed');
  const current = resolvePhase(phase, isOpen);
  if (current !== phase) setPhase(current);

  useLayoutEffect(() => {
    if (current !== 'entering' && current !== 'exiting') return undefined;
    const next = current === 'entering' ? 'open' : 'closed';
    const settle = () =>
      waitForAnimations(listAnimations(ref.current), () => {
        setPhase((latest) => (latest === current ? next : latest));
      });
    if (current === 'exiting' || !readsEnterLater) return settle();
    // Read the enter animations a frame later, once the browser has computed the element's style,
    // instead of forcing that style pass now.
    const view = getOwnerWindow(ref.current);
    let stop = () => {};
    const frame = view.requestAnimationFrame(() => {
      stop = settle();
    });
    return () => {
      view.cancelAnimationFrame(frame);
      stop();
    };
  }, [current, ref, readsEnterLater]);

  return {
    isMounted: current !== 'closed',
    isEntering: current === 'entering',
    isExiting: current === 'exiting',
  };
}
