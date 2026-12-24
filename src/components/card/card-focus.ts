'use client';

// Keeps focus in a card whose focused element a collapse or a smaller presentation took away.

import { type RefObject, useLayoutEffect, useRef } from 'react';
import { useFocusRecovery } from '../../utils/use-focus-recovery.js';
import { cardHooks as hooks } from './card-hooks.js';

const slotSelector = (slot: 'toggle' | 'more' | 'action') => `.${hooks.slotClass(slot)}`;
/** Where focus goes instead, in order of preference. */
const togglesFirst = [slotSelector('toggle'), slotSelector('more'), slotSelector('action')];
/** After a smaller presentation, the More button holds what was focused. */
const moreFirst = [slotSelector('more'), slotSelector('toggle'), slotSelector('action')];

function isGone(element: Element): boolean {
  return !element.isConnected || element.closest('[hidden]') !== null;
}

/**
 * After the card collapses or changes presentation, moves focus that was inside the card to the
 * card's toggle, More button or action when the focused element was hidden or removed. Focus
 * elsewhere, or on an element still shown, stays where it is.
 */
export function useFocusRescue(
  rootRef: RefObject<HTMLElement | null>,
  presentation: string,
  isExpanded: boolean,
) {
  const shown = useRef({ presentation, isExpanded });
  const recover = () => {
    const root = rootRef.current;
    const hasPresentationChanged = shown.current.presentation !== presentation;
    // The host may take a control out of a card that stays as it is; its focus is the host's.
    if (!root || (!hasPresentationChanged && shown.current.isExpanded === isExpanded)) return null;
    const own = (candidate: HTMLElement) =>
      !isGone(candidate) &&
      !candidate.matches(':disabled') &&
      candidate.closest(`.${hooks.className}`) === root;
    return (hasPresentationChanged ? moreFirst : togglesFirst)
      .map((selector) => [...root.querySelectorAll<HTMLElement>(selector)].find(own))
      .find(Boolean);
  };
  useFocusRecovery(rootRef, recover, { isUnavailable: isGone });
  // After the recovery, which compares this commit with the one before.
  useLayoutEffect(() => {
    shown.current = { presentation, isExpanded };
  }, [presentation, isExpanded]);
}
