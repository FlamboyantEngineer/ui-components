'use client';

// When the composer's row is too narrow for its controls' labels (UIC-MESSAGE-COMPOSER-6.4).

import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { listenFontsLoaded } from '../../utils/listen-fonts-loaded.js';
import { observeMutations } from '../../utils/observe-changes.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import { useRoomGrowth } from '../../utils/use-room-growth.js';

/** What the row's controls say, and at what size: other words may fit where these did not. */
function describeControls(row: HTMLElement): string {
  const names = [...row.querySelectorAll('[aria-label]')].map((control) =>
    control.getAttribute('aria-label'),
  );
  const fontSize = row.ownerDocument.defaultView?.getComputedStyle(row).fontSize;
  return [fontSize, row.textContent, ...names].join('\n');
}

/**
 * Whether the row is compact: it becomes so when its content is wider than it, and stays so until it
 * is again as wide as the content was then, so dropping the labels cannot undo itself, or until its
 * controls say something else or a box around it grows without it (a composer as wide as its
 * content) or fonts finish loading, which is measured with the labels before the browser paints.
 */
export function useCompactRow(
  rowRef: RefObject<HTMLElement | null>,
  groupRefs: readonly RefObject<HTMLElement | null>[],
): boolean {
  // The content's width when the row became compact; null while it is not.
  const [fullWidth, setFullWidth] = useState<number | null>(null);
  const isCompact = fullWidth !== null;
  /** What the controls said once the row was compact; null while it is not. */
  const compactControls = useRef<string | null>(null);
  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    const isChanged =
      compactControls.current !== null && compactControls.current !== describeControls(row);
    setFullWidth((width) => {
      if (width === null) return row.scrollWidth > row.clientWidth ? row.scrollWidth : null;
      return isChanged || row.clientWidth >= width ? null : width;
    });
  }, [rowRef]);
  // The row and the groups, which resize with their controls and may outgrow a row that keeps its
  // width, report every change of size.
  useResizeObserver([rowRef, ...groupRefs], measure);
  useRoomGrowth(() => rowRef.current, {
    isActive: isCompact,
    onGrow: () => setFullWidth(null),
  });
  // Measured at mount, and at once when the labels come back.
  useLayoutEffect(() => {
    if (!isCompact) measure();
  }, [isCompact, measure]);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!isCompact || !row) return undefined;
    compactControls.current = describeControls(row);
    const changes = { characterData: true, childList: true, subtree: true };
    const stop = observeMutations([row], { ...changes, attributeFilter: ['aria-label'] }, measure);
    // Labels that did not fit in the fallback font may fit in the one that arrives.
    const stopFonts = listenFontsLoaded(row, () => setFullWidth(null));
    return () => {
      stop();
      stopFonts();
      compactControls.current = null;
    };
  }, [isCompact, measure, rowRef]);
  return isCompact;
}
