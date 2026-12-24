'use client';

import { useCallback } from 'react';
import type { Key } from '../../core/props.js';
import { keyListCodec } from '../../utils/json-codec.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import { useKeySet } from '../../utils/use-key-set.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import type { TreeItemData, TreeProps } from './tree-props.js';

type TreeExpansionOptions = Pick<
  TreeProps<TreeItemData>,
  'expandedKeys' | 'defaultExpandedKeys' | 'onExpandedChange' | 'persistKey'
>;

/** Which rows show their children, and how to change that. */
export interface TreeExpansion {
  /** The rows whose children show. */
  expandedKeys: Set<Key>;
  /** Shows and hides rows: stored unless controlled, then reported. */
  setExpandedKeys: (keys: Set<Key>) => void;
  /** Shows one row's children. */
  expand: (key: Key) => void;
}

/**
 * Expansion that is controlled by `expandedKeys`, or owned by the tree from `defaultExpandedKeys`
 * and, with `persistKey`, kept in the provider's storage.
 */
export function useTreeExpansion({
  expandedKeys,
  defaultExpandedKeys,
  onExpandedChange,
  persistKey,
}: TreeExpansionOptions): TreeExpansion {
  const [keys, setKeys] = usePersistedValue<Key[]>({
    value: expandedKeys && Array.from(materializeIterator(expandedKeys)),
    defaultValue: () => Array.from(materializeIterator(defaultExpandedKeys ?? [])),
    persistKey,
    codec: keyListCodec,
  });
  const expanded = useKeySet(keys);
  const setExpandedKeys = useCallback(
    (next: Set<Key>) => {
      setKeys([...next]);
      onExpandedChange?.(next);
    },
    [setKeys, onExpandedChange],
  );
  const expand = useCallback(
    (key: Key) => {
      if (!expanded.has(key)) setExpandedKeys(new Set([...expanded, key]));
    },
    [expanded, setExpandedKeys],
  );
  return { expandedKeys: expanded, setExpandedKeys, expand };
}
