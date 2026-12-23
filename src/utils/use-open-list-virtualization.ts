'use client';

import { useState } from 'react';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from './automatic-virtualization.js';

/** A list held out of virtualization while it is read virtualizes past this many items after all. */
const HELD_COUNT = 500;

interface OpenListVirtualization {
  view: string | null;
  isVirtual: boolean;
  isEmpty: boolean;
  isPaged: boolean;
}

interface VirtualizationView {
  /** What the reader has open, such as a page's path; `null` while the list is closed. */
  view: string | null;
  /** More items follow as the reader scrolls: they arrive a page at a time, at the reader's pace. */
  isPaged?: boolean | undefined;
}

/**
 * Whether a list the reader opens virtualizes by itself: when it holds more than 100 items as it
 * opens. Switching mounts the list afresh, which drops its highlight and scroll offset, so the
 * choice holds while the list is open: items that arrive under the reader change it only when the
 * list was empty before, or grew past 500 items at once rather than page by page.
 */
export function useOpenListVirtualization(
  count: number,
  { view, isPaged = false }: VirtualizationView,
): boolean {
  const isLong = count > AUTOMATIC_VIRTUALIZATION_COUNT;
  const isEmpty = count === 0;
  const [held, setHeld] = useState<OpenListVirtualization>({
    view,
    isVirtual: isLong,
    isEmpty,
    isPaged,
  });
  const isOpening = view !== null && view !== held.view;
  // The last page arrives with no further page to load.
  const wasPaged = isPaged || (held.isPaged && !isOpening);
  const mayStart = held.isEmpty ? isLong : count > HELD_COUNT && !wasPaged;
  const isVirtual = isOpening ? isLong : held.isVirtual || (view !== null && mayStart);
  if (
    view !== held.view ||
    isVirtual !== held.isVirtual ||
    isEmpty !== held.isEmpty ||
    wasPaged !== held.isPaged
  ) {
    setHeld({ view, isVirtual, isEmpty, isPaged: wasPaged });
  }
  return isVirtual;
}
