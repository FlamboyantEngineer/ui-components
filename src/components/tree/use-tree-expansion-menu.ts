// The tree's own context menu commands: Expand all and Collapse all (specs/TREE.md, UIC-TREE-3.10).
import { useCallback, useMemo } from 'react';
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
  /** Collapses every branch. */
  collapseAll: () => void;
}

/** The keys of the tree's own entries, apart from the owner's. */
export const treeExpansionKeys = {
  separator: 'ui-tree-expansion',
  expandAll: 'ui-tree-expand-all',
  collapseAll: 'ui-tree-collapse-all',
} as const;

/**
 * The commands, or none while they are off (`branches` is null) or the tree has no branch.
 * `expansion` is the one the tree shows, the filter's while one filters.
 */
export function useTreeExpansionMenu(
  branches: TreeBranches | null,
  expansion: TreeExpansion,
): TreeExpansionMenu | null {
  const { expandedKeys, setExpandedKeys } = expansion;
  const expandAll = useCallback(() => {
    if (branches) setExpandedKeys(new Set([...expandedKeys, ...branches.loaded]));
  }, [branches, expandedKeys, setExpandedKeys]);
  const collapseAll = useCallback(() => {
    if (!branches) return;
    const kept = new Set(expandedKeys);
    for (const key of branches.all) kept.delete(key);
    setExpandedKeys(kept);
  }, [branches, expandedKeys, setExpandedKeys]);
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
