'use client';

import { type RefObject, useState } from 'react';
import { useHoldFocusOnLeave } from '../core/loading-boundary.js';
import { getDeepActiveElement } from './focus-target.js';
import { isHTMLElement } from './is-element.js';
import { useOpenerRecovery } from './opener-recovery.js';
import { getOwnerDocument } from './owner-window.js';

interface OpenerOptions {
  /** The modal's element, whose focus the opener takes back. */
  dialogRef: RefObject<HTMLElement | null>;
  /** Where the modal renders: the opener is focused in its document. */
  container: Element | null | undefined;
  /** The caller's choice of where focus goes instead of the opener. */
  getTarget?: (() => HTMLElement | null) | undefined;
}

/**
 * The element focused as a modal opens, read while the caller first renders, before focus moves in.
 * Once the caller leaves the page, focus waits on the boundary of the content the modal was opened
 * from while that content loads, and moves on from an opener that cannot take it back.
 */
export function useOpener({ dialogRef, container, getTarget }: OpenerOptions): Element | null {
  const [opener] = useState(() => getDeepActiveElement(getOwnerDocument(container)));
  useHoldFocusOnLeave(
    () => dialogRef.current,
    () => getTarget?.() ?? (isHTMLElement(opener) ? opener : null),
  );
  useOpenerRecovery(container);
  return opener;
}
