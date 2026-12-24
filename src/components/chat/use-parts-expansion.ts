'use client';

import { useEffect, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { readOwn } from '../../utils/read-own.js';
import type { ChatPartsExpansion, ChatPartsProps } from './chat-parts.js';
import type { ChatPartsItem } from './chat-parts-grouping.js';
import { isAwaitingReader } from './chat-reply.js';

const noChoices: ChatPartsExpansion = { parts: {}, groups: {} };

export interface PartsExpansion {
  expanded: ChatPartsExpansion;
  setExpanded: (kind: keyof ChatPartsExpansion, id: string, isExpanded: boolean) => void;
}

/**
 * An approval opens a closed group once, even when several arrive at the same time. Keep
 * the call and group ids separate so punctuation in either can't mask a new request.
 */
function useApprovalReveal(
  items: readonly ChatPartsItem[],
  expanded: ChatPartsExpansion,
  update: (value: ChatPartsExpansion) => void,
) {
  const seen = useRef(new Map<string, string>());
  useEffect(() => {
    const current = new Map<string, string>();
    const closed = new Set<string>();
    for (const item of items) {
      if (item.kind !== 'steps') continue;
      for (const step of item.steps) {
        if (!isAwaitingReader(step)) continue;
        current.set(step.id, item.id);
        if (seen.current.get(step.id) !== item.id && readOwn(expanded.groups, item.id) === false) {
          closed.add(item.id);
        }
      }
    }
    seen.current = current;
    if (closed.size === 0) return;
    const groups = {
      ...expanded.groups,
      ...Object.fromEntries([...closed].map((id) => [id, true])),
    };
    update({ ...expanded, groups });
  }, [items, expanded, update]);
}

/** Keyed disclosures share one owner, even when a part moves into a group. */
export function usePartsExpansion(
  items: readonly ChatPartsItem[],
  {
    expandedParts,
    onExpandedPartsChange,
  }: Pick<ChatPartsProps, 'expandedParts' | 'onExpandedPartsChange'>,
): PartsExpansion {
  const [expanded, update] = useControllableState(expandedParts, noChoices, onExpandedPartsChange);
  useApprovalReveal(items, expanded, update);
  return {
    expanded,
    setExpanded: (kind, id, value) =>
      update({ ...expanded, [kind]: { ...expanded[kind], [id]: value } }),
  };
}
