'use client';

// Whether a collapsible thread shows its body (specs/COMMENT-THREAD.md, UIC-COMMENT-THREAD-1.19).

import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { CommentThreadProps } from './comment-thread.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';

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

/**
 * The body of a collapsible thread: one element the toggle controls, hidden while collapsed but kept
 * mounted, so drafts and pending replies outlast a collapse. Other threads draw the body unwrapped.
 */
export function CollapsibleBody({
  expansion,
  children,
}: {
  expansion: ThreadExpansion | null;
  children: ReactNode;
}) {
  if (!expansion) return children;
  return (
    <div {...hooks.slot('body')} id={expansion.bodyId} hidden={!expansion.isExpanded || undefined}>
      {children}
    </div>
  );
}
