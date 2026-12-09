'use client';

// Moving focus between the rows of a tree comparison: to the next difference or a moved node's twin.

import { type FocusEvent, useEffect, useRef } from 'react';
import type { Key } from '../../core/props.js';
import type { CompareTreeNode } from '../../utils/compare-trees.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import type { TreeHandle } from '../tree/tree-props.js';
import { findNextChange, type TreeCompareRowIndex } from './tree-compare-rows.js';

interface TreeCompareNavigationOptions<T extends CompareTreeNode> {
  index: TreeCompareRowIndex<T>;
  expandedKeys: ReadonlySet<Key>;
  setExpandedKeys: (keys: Set<Key>) => void;
}

/** The collapsed rows above a row, outermost first. */
function collapsedAncestors<T extends CompareTreeNode>(
  index: TreeCompareRowIndex<T>,
  expandedKeys: ReadonlySet<Key>,
  key: Key,
): Key[] {
  const hidden: Key[] = [];
  let ancestor = index.parent.get(key);
  while (ancestor !== undefined) {
    if (!expandedKeys.has(ancestor)) hidden.push(ancestor);
    ancestor = index.parent.get(ancestor);
  }
  return hidden.reverse();
}

/**
 * Reveals rows and moves focus to them through the tree's handle, which scrolls a row the
 * windowed tree has not drawn into place first. A row under collapsed rows waits for them to
 * expand; a newer request or focus on another row drops the waiting one. The row the reader last
 * focused is where a step to the next or the previous difference starts.
 */
export function useTreeCompareNavigation<T extends CompareTreeNode>(
  options: TreeCompareNavigationOptions<T>,
) {
  const { index, expandedKeys, setExpandedKeys } = options;
  const handleRef = useRef<TreeHandle>(null);
  const currentKey = useRef<Key | null>(null);
  const pendingKey = useRef<Key | null>(null);

  useEffect(() => {
    const key = pendingKey.current;
    if (key === null || collapsedAncestors(index, expandedKeys, key).length > 0) return;
    pendingKey.current = null;
    void handleRef.current?.focusKey(key);
  }, [index, expandedKeys]);

  const reveal = (key: Key) => {
    currentKey.current = key;
    const hidden = collapsedAncestors(index, expandedKeys, key);
    if (hidden.length === 0) {
      pendingKey.current = null;
      void handleRef.current?.focusKey(key);
      return;
    }
    pendingKey.current = key;
    setExpandedKeys(new Set([...expandedKeys, ...hidden]));
  };

  return {
    handleRef,
    reveal,
    step: (step: 1 | -1) => {
      const target = findNextChange(index, { from: currentKey.current, step });
      if (target) reveal(target.id);
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      const row = event.target.closest('[role="row"]');
      const key = row?.getAttribute('data-key');
      const focused =
        key === null || key === undefined ? undefined : index.byId.get(fromCollectionKey(key));
      if (focused) {
        currentKey.current = focused.id;
        pendingKey.current = null;
      }
    },
  };
}
