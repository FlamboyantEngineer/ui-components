// The tree's own context menu commands: Expand all and Collapse all (specs/TREE.md, UIC-TREE-3.10).
import { type RefObject, useCallback, useMemo } from 'react';
import type { Key } from '../../core/props.js';
import type { TreeBranches } from './use-tree-branches.js';
import type { TreeExpansion } from './use-tree-expansion.js';

/** The tree's expansion commands as each row's menu reads them. */
export interface TreeExpansionMenu {
  /** Whether a branch with loaded children is collapsed. */
  canExpand: boolean;
  /** Whether a branch is expanded. */
  canCollapse: boolean;
  /** Expands every branch whose children are loaded. */
  expandAll: () => void;
  /** Collapses every branch, from the menu of the row `from`. */
  collapseAll: (from: Key) => void;
}

/** The keys of the tree's own entries, apart from the owner's. */
export const treeExpansionKeys = {
  separator: 'ui-tree-expansion',
  expandAll: 'ui-tree-expand-all',
  collapseAll: 'ui-tree-collapse-all',
} as const;

/**
 * The commands, or none while they are off (`branches` is null) or the tree has no branch.
 * `expansion` is the one the tree shows, the filter's while one filters. `collapsedFromRef` receives the
 * row whose menu collapsed the tree, so focus can follow it to its branch (`useTreeHandle`).
 */
export function useTreeExpansionMenu(
  branches: TreeBranches | null,
  expansion: TreeExpansion,
  collapsedFromRef: RefObject<Key | null>,
): TreeExpansionMenu | null {
  const { expandedKeys, setExpandedKeys } = expansion;
  const expandAll = useCallback(() => {
    if (branches) setExpandedKeys(new Set([...expandedKeys, ...branches.loaded]));
  }, [branches, expandedKeys, setExpandedKeys]);
  const collapseAll = useCallback(
    (from: Key) => {
      if (!branches) return;
      collapsedFromRef.current = from;
      const kept = new Set(expandedKeys);
      for (const key of branches.all) kept.delete(key);
      setExpandedKeys(kept);
    },
    [branches, expandedKeys, setExpandedKeys, collapsedFromRef],
  );
  return useMemo(() => {
    if (!branches || branches.all.length === 0) return null;
    return {
      canExpand: branches.loaded.some((key) => !expandedKeys.has(key)),
      canCollapse: branches.all.some((key) => expandedKeys.has(key)),
      expandAll,
      collapseAll,
    };
  }, [branches, expandedKeys, expandAll, collapseAll]);
}
