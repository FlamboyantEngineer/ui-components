'use client';

// Whether a collapsible thread shows its body (specs/COMMENT-THREAD.md, UIC-COMMENT-THREAD-1.19).

import { useEffect, useId, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { CommentThreadProps } from './comment-thread.js';

/** The expansion of a collapsible thread, or `null` for a thread that cannot collapse. */
export interface ThreadExpansion {
  isExpanded: boolean;
  /** Expands a collapsed thread and collapses an expanded one. */
  toggle: () => void;
  /** The `id` of the body the toggle controls. */
  bodyId: string;
}

/**
 * The thread's expanded state, controlled by `isExpanded` or held from `defaultExpanded`. A thread
 * that becomes selected while collapsed asks to expand, so selecting its marker opens it; collapsing
 * a selected thread afterwards stays possible.
 */
export function useThreadExpansion(
  {
    isCollapsible,
    isExpanded,
    defaultExpanded,
    onExpandedChange,
  }: Pick<
    CommentThreadProps,
    'isCollapsible' | 'isExpanded' | 'defaultExpanded' | 'onExpandedChange'
  >,
  isSelected: boolean,
): ThreadExpansion | null {
  const bodyId = useId();
  const [expanded, setExpanded] = useControllableState(
    isExpanded,
    defaultExpanded ?? true,
    onExpandedChange,
  );
  const wasSelected = useRef(false);
  useEffect(() => {
    const isNewlySelected = isSelected && !wasSelected.current;
    wasSelected.current = isSelected;
    if (isNewlySelected && isCollapsible === true) setExpanded(true);
  }, [isSelected, isCollapsible, setExpanded]);
  if (isCollapsible !== true) return null;
  return { isExpanded: expanded, toggle: () => setExpanded(!expanded), bodyId };
}
