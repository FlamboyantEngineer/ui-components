'use client';

// When the composer's row is too narrow for its controls' labels (UIC-MESSAGE-COMPOSER-6.4).

import { type RefObject, useLayoutEffect } from 'react';
import { observeMutations } from '../../utils/observe-changes.js';
import { useLabelFold } from '../../utils/use-label-fold.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';

/** What the row's controls say, and at what size: other words may fit where these did not. */
function describeControls(row: HTMLElement): string {
  const names = [...row.querySelectorAll('[aria-label]')].map((control) =>
    control.getAttribute('aria-label'),
  );
  const fontSize = row.ownerDocument.defaultView?.getComputedStyle(row).fontSize;
  return [fontSize, row.textContent, ...names].join('\n');
}

/**
 * Whether the row is compact: it becomes so when its content is wider than it, and stays so until
 * its labels fit again (`useLabelFold`), in a composer as wide as its content too.
 */
export function useCompactRow(
  rowRef: RefObject<HTMLElement | null>,
  groupRefs: readonly RefObject<HTMLElement | null>[],
): boolean {
  const { isFolded: isCompact, measure } = useLabelFold(rowRef, {
    isActive: true,
    measureNeed: (row) => row.scrollWidth,
    measureRoom: (row) => row.clientWidth,
    describe: describeControls,
    findBox: (row) => row,
  });
  // The row and the groups, which resize with their controls and may outgrow a row that keeps its
  // width, report every change of size.
  useResizeObserver([rowRef, ...groupRefs], measure);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!isCompact || !row) return undefined;
    const changes = { characterData: true, childList: true, subtree: true };
    return observeMutations([row], { ...changes, attributeFilter: ['aria-label'] }, measure);
  }, [isCompact, measure, rowRef]);
  return isCompact;
}
