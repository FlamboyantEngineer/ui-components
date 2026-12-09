'use client';

import { type RefObject, useLayoutEffect } from 'react';
import { containsComposed, getDeepActiveElement } from '../../utils/focus-target.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isNode } from '../../utils/is-element.js';
import { useLatest } from '../../utils/use-latest.js';

interface SheetEntranceOptions {
  /** The sheet's overlay, which holds its backdrop and panel. */
  overlayRef: RefObject<HTMLElement | null>;
  /** The element that had focus when the drawer opened: its trigger. */
  opener: Element | null;
  isEntering: boolean;
  /** Whether Escape is refused (`isEscapeDismissDisabled` or `isDismissDisabled`). */
  refusesEscape: boolean;
  close: () => void;
}

/** The events of a press, which on the trigger or the backdrop would close the entering sheet. */
const pressEvents = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'] as const;

/**
 * While the panel slides in, React Aria's sheet keeps focus out of the dialog, so the dialog's
 * Escape handler and focus trap are not reached yet. From the first frame of the entrance this
 * moves focus to the overlay, which blocks the page behind for the keyboard, handles Escape as the
 * dialog would (closing unless refused), and ignores the second half of a double click, on the
 * trigger or on the backdrop where it covers the trigger, which would otherwise close the drawer as it opens
 * and drop focus to the page.
 */
export function useSheetEntrance({
  overlayRef,
  opener,
  isEntering,
  refusesEscape,
  close,
}: SheetEntranceOptions) {
  const latest = useLatest({ refusesEscape, close });
  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    const view = overlay?.ownerDocument.defaultView;
    if (!isEntering || !overlay || !view) return undefined;
    // The overlay takes focus only while the panel slides in: left focusable, a later press on the
    // backdrop would focus it, and the dialog's focus scope would not take focus back.
    const ownsTabIndex = !overlay.hasAttribute('tabindex');
    if (!containsComposed(overlay, getDeepActiveElement(overlay.ownerDocument))) {
      if (ownsTabIndex) overlay.tabIndex = -1;
      overlay.focus({ preventScroll: true });
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isComposingKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!latest.current.refusesEscape) latest.current.close();
    };
    const content = overlay.querySelector('[data-sheet-content]');
    // Where the trigger was drawn when the drawer opened: a press there on the backdrop is the second
    // half of a double click, while a press elsewhere on the backdrop still closes the drawer.
    const openerBox = opener?.getBoundingClientRect();
    const isOverOpener = (event: Event) =>
      openerBox !== undefined &&
      'clientX' in event &&
      typeof event.clientX === 'number' &&
      'clientY' in event &&
      typeof event.clientY === 'number' &&
      event.clientX >= openerBox.left &&
      event.clientX <= openerBox.right &&
      event.clientY >= openerBox.top &&
      event.clientY <= openerBox.bottom;
    const onPress = (event: Event) => {
      const { target } = event;
      if (!isNode(target) || content?.contains(target)) return;
      const onOpener = opener?.contains(target) === true;
      if (!onOpener && !(overlay.contains(target) && isOverOpener(event))) return;
      event.preventDefault();
      event.stopPropagation();
    };
    view.addEventListener('keydown', onKeyDown, true);
    for (const type of pressEvents) view.addEventListener(type, onPress, true);
    return () => {
      if (ownsTabIndex) overlay.removeAttribute('tabindex');
      view.removeEventListener('keydown', onKeyDown, true);
      for (const type of pressEvents) view.removeEventListener(type, onPress, true);
    };
  }, [overlayRef, opener, isEntering, latest]);
}
