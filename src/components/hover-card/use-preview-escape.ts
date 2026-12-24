'use client';

import { type RefObject, useContext, useEffect } from 'react';
import { useOverlayPresence } from '../../core/overlay-presence.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isElement } from '../../utils/is-element.js';
import { NestedOverlaysContext } from '../../utils/nested-overlays.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import type { PreviewState } from '../../utils/use-preview-state.js';

interface PreviewEscapeRefs {
  triggerRef: RefObject<HTMLElement | null>;
  popoverRef: RefObject<HTMLElement | null>;
}

/**
 * A preview does not take focus when hovered. An unhandled Escape from the page therefore never
 * reaches React Aria's trigger or popover. Let those owners and any interactive overlay go first,
 * then close the current preview without moving the page's focus. The dialog, popover or drawer the
 * trigger sits in closes it itself, before it closes on the same key.
 */
export function usePreviewEscape(
  state: PreviewState,
  { triggerRef, popoverRef }: PreviewEscapeRefs,
) {
  const overlays = useOverlayPresence();
  const enclosing = useContext(NestedOverlaysContext);
  useEffect(() => {
    if (!state.isOpen) return undefined;
    return enclosing?.register({
      token: state,
      close: () => state.close(true),
      isCurrentPreview: () => state.isCurrent(),
      holdsEscape: false,
      closesOnPress: () => false,
    });
  }, [state, enclosing]);
  useEffect(() => {
    if (!state.isOpen) return;
    const owner = getOwnerDocument(triggerRef.current);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || isComposingKey(event)) return;
      if (!state.isCurrent() || overlays.isActive()) return;
      const path = event.composedPath();
      // A key the trigger/card already owns stays on its ordinary React Aria path. A different
      // dialog also keeps its priority when it refuses keyboard dismissal.
      if (
        path.some(
          (target) =>
            isElement(target) &&
            (triggerRef.current?.contains(target) ||
              popoverRef.current?.contains(target) ||
              target.getAttribute('role') === 'dialog' ||
              target.getAttribute('role') === 'alertdialog'),
        )
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      state.close(true);
    };
    owner.addEventListener('keydown', onKeyDown);
    return () => {
      owner.removeEventListener('keydown', onKeyDown);
    };
  }, [state, triggerRef, popoverRef, overlays]);
}
