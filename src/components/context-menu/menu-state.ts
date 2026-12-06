'use client';

import { type RefObject, useEffect } from 'react';
import { isElement } from '../../utils/is-element.js';
import { getOwnerDocument } from '../../utils/owner-window.js';

/**
 * Closes an open menu on a secondary press (or Control-click) outside every menu popover, where the
 * browser then shows its own menu. React Aria's outside-press dismissal handles primary presses only.
 */
export function useCloseOnSecondaryPress(
  isOpen: boolean,
  close: () => void,
  ownerRef: RefObject<Element | null>,
): void {
  useEffect(() => {
    if (!isOpen) return undefined;
    const owner = getOwnerDocument(ownerRef.current);
    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 2 && !(event.button === 0 && event.ctrlKey)) return;
      if (isElement(event.target) && event.target.closest('.ui-menu-popover')) return;
      close();
    };
    owner.addEventListener('mousedown', onMouseDown, true);
    return () => owner.removeEventListener('mousedown', onMouseDown, true);
  }, [isOpen, close, ownerRef]);
}
