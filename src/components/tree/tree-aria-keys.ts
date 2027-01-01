import type { Key } from '../../core/props.js';
import {
  toCollectionExpansionProps,
  toCollectionSelectionProps,
} from '../../utils/collection-selection.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { treeDraftKey } from './tree-level.js';
import type { TreeItemData, TreeProps } from './tree-props.js';
import type { TreeExpansion } from './use-tree-expansion.js';
import type { TreeSelection } from './use-tree-selection.js';

interface TreeAriaKeysOptions {
  selection: TreeSelection['props'];
  expansion: TreeExpansion;
  disabledKeys: Iterable<Key> | undefined;
  onAction: TreeProps<TreeItemData>['onAction'];
  /** A draft row shows, which no key lands on (UIC-TREE-10.1). */
  hasDraft?: boolean | undefined;
}

/** Collection primitives receive encoded ids; owners and tree models keep their original keys. */
export function createTreeAriaKeys(options: TreeAriaKeysOptions) {
  const { selection, expansion, disabledKeys, onAction } = options;
  const keys = toCollectionSelectionProps({ ...selection, disabledKeys });
  return {
    ...keys,
    disabledKeys: options.hasDraft
      ? [...(keys.disabledKeys ?? []), treeDraftKey]
      : keys.disabledKeys,
    ...toCollectionExpansionProps({
      expandedKeys: expansion.expandedKeys,
      onExpandedChange: expansion.setExpandedKeys,
    }),
    onAction: onAction
      ? (key: Key) => {
          const original = fromCollectionKey(key);
          if (toCollectionKey(original) === key) onAction(original);
        }
      : undefined,
  };
}
