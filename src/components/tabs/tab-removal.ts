'use client';

import type { Key } from '../../core/props.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isTabAvailable, type TabsShared } from './tab-actions.js';

/** One close request for the host to apply to its tabs. */
export interface TabRemoval {
  /** The action requested from the tab. */
  type: 'close' | 'close-others' | 'close-all';
  /** The tab that received the gesture or opened the menu. */
  key: Key;
  /** All affected tab IDs in list order, including any in overflow. */
  keys: readonly Key[];
}

export interface TabRemovalActions {
  bulk: boolean;
  canRemove: (key: Key, type?: TabRemoval['type']) => boolean;
  remove: (key: Key, type?: TabRemoval['type']) => void;
}

/** Read the collection, which also holds tabs the overflow menu hides. */
function listRemovalKeys(shared: TabsShared, key: Key, type: TabRemoval['type']): Key[] {
  const state = shared.stateRef.current;
  if (!state || !isTabAvailable(shared, key)) return [];
  const canRemove = (candidate: Key) => {
    const props = state.collection.getItem(candidate)?.props;
    return (
      !!props &&
      typeof props === 'object' &&
      'data-removable' in props &&
      props['data-removable'] === 'true' &&
      isTabAvailable(shared, candidate)
    );
  };
  if (type === 'close') return canRemove(key) ? [key] : [];
  const keys: Key[] = [];
  for (const node of state.collection) {
    if (type === 'close-others' && node.key === key) continue;
    if (canRemove(node.key)) keys.push(node.key);
  }
  return keys;
}

/** Resolve against the current collection again on activation, including for a customized menu. */
export function createTabRemoval(
  shared: TabsShared,
  bulk: boolean,
  onRemove: (request: TabRemoval) => void,
): TabRemovalActions {
  return {
    bulk,
    canRemove: (key, type = 'close') => listRemovalKeys(shared, key, type).length > 0,
    remove(key, type = 'close') {
      if (!bulk && type !== 'close') return;
      const keys = listRemovalKeys(shared, key, type);
      if (keys.length > 0)
        onRemove({ type, key: fromCollectionKey(key), keys: keys.map(fromCollectionKey) });
    },
  };
}
