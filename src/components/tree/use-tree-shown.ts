'use client';

// The rows a tree shows and how it reveals them, with the new item's row among them (UIC-TREE-10).
import type { Ref } from 'react';
import { useTreeDraft } from './tree-draft.js';
import type { TreeHandle, TreeItemData, TreeProps } from './tree-props.js';
import { useTreeHandle } from './tree-reveal.js';
import { useTreeDraftFocus } from './use-tree-draft-focus.js';
import { useTreeExpansion } from './use-tree-expansion.js';
import { useTreeFilter } from './use-tree-filter.js';

type ExpansionOptions = Parameters<typeof useTreeExpansion>[0];

/** The owner's draft, the reader's own expansion, and the rows the filter keeps with the draft's way. */
export function useTreeShown<T extends TreeItemData>(options: {
  items: readonly T[];
  row: Pick<TreeProps<T>, 'getTextValue'> & {
    getChildren: (item: T) => readonly T[] | undefined;
    hasStateMark: boolean;
  };
  features: Pick<TreeProps<T>, 'filterText' | 'filter'>;
  expansion: ExpansionOptions;
  draft: Pick<TreeProps<T>, 'draft' | 'onDraftAction'>;
}) {
  const { items, row, features } = options;
  const ownExpansion = useTreeExpansion(options.expansion);
  const draft = useTreeDraft({ ...options.draft, hasStateMark: row.hasStateMark });
  const filtered = useTreeFilter({
    items,
    getChildren: row.getChildren,
    getTextValue: row.getTextValue,
    filterText: features.filterText,
    filter: features.filter,
    expansion: ownExpansion,
    keepKey: draft?.parentId,
  });
  return { ownExpansion, draft, filtered };
}

type HandleOptions<T extends TreeItemData> = Parameters<typeof useTreeHandle<T>>[1];

/** The tree's handle, and the focus a new draft takes and gives back. */
export function useTreeReveal<T extends TreeItemData>(
  options: Omit<HandleOptions<T>, 'isVirtualized' | 'ref'> & {
    root: {
      handleRef?: Ref<TreeHandle> | undefined;
      ref?: Ref<HTMLDivElement> | undefined;
      rowHeight: number | null;
    };
    draft: Pick<ReturnType<typeof useTreeShown<T>>, 'draft' | 'ownExpansion'>;
  },
) {
  const { root, draft, ...handle } = options;
  const { rootRef, revealRef, ...reveal } = useTreeHandle(root.handleRef, {
    ...handle,
    isVirtualized: root.rowHeight !== null,
    ref: root.ref,
  });
  useTreeDraftFocus(draft.draft, {
    all: handle.all,
    expansion: draft.ownExpansion,
    shownExpandedKeys: handle.expandedKeys,
    rootRef,
    revealRef,
  });
  return reveal;
}
