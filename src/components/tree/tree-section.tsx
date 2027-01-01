'use client';

import { type ReactElement, useCallback, useMemo } from 'react';
import { Collection, TreeHeader, TreeSection } from '../../primitives/index.js';
import { toSectionKey } from '../../utils/to-collection-key.js';
import type { TreeDraftModel } from './tree-draft.js';
import { treeHooks as hooks } from './tree-hooks.js';
import type { TreeItemData, TreeSectionData } from './tree-props.js';

/** A section of the tree as it draws it: its heading and its top-level items, in order. */
interface TreeShownSection<T> {
  /** The collection key of the section, apart from every item key. */
  id: string;
  section: TreeSectionData;
  items: readonly T[];
}

/** The top-level rows without a section, then each section with its rows in first-item order. */
function groupSections<T extends TreeItemData>(
  items: readonly T[],
  getSection: (item: T) => TreeSectionData | undefined,
) {
  const loose: T[] = [];
  const sections = new Map<string, { section: TreeSectionData; items: T[] }>();
  for (const item of items) {
    const section = getSection(item);
    if (!section) {
      loose.push(item);
      continue;
    }
    const id = toSectionKey(section.id);
    const group = sections.get(id) ?? { section, items: [] };
    group.items.push(item);
    sections.set(id, group);
  }
  return { loose, sections: [...sections].map(([id, group]) => ({ id, ...group })) };
}

/** The tree's rows under their sections, or null for a tree without sections. */
export function useSections<T extends TreeItemData>(
  items: readonly T[],
  getSection: ((item: T) => TreeSectionData | undefined) | undefined,
) {
  return useMemo(() => (getSection ? groupSections(items, getSection) : null), [items, getSection]);
}

/**
 * Draws a category section: React Aria's row group, named by its heading row, which the keyboard
 * and selection pass over, then the section's rows at the top level of the tree.
 */
function useTreeSectionRenderer<T extends TreeItemData>(
  renderItem: (item: T) => ReactElement,
): (shown: TreeShownSection<T>) => ReactElement {
  return useCallback(
    (shown: TreeShownSection<T>) => (
      <TreeSection id={shown.id} className={hooks.slotClass('section')}>
        <TreeHeader className={hooks.slotClass('section-header')}>{shown.section.label}</TreeHeader>
        <Collection items={shown.items} dependencies={[renderItem]}>
          {renderItem}
        </Collection>
      </TreeSection>
    ),
    [renderItem],
  );
}

/**
 * The tree's collection children: its rows, or its loose rows and then its sections, after the
 * row of a new item at the top (UIC-TREE-10.1). `items` is what React Aria takes as its items.
 */
export function useTreeChildren<T extends TreeItemData>(options: {
  shown: { loose: readonly T[]; sections: readonly TreeShownSection<T>[] } | null;
  renderItem: (item: T) => ReactElement;
  dependencies: readonly unknown[];
  draft: TreeDraftModel | null;
  items: readonly T[];
}) {
  const { shown, renderItem, dependencies, draft } = options;
  const renderSection = useTreeSectionRenderer(renderItem);
  const lead = draft && draft.parentId === null ? draft.element : null;
  if (!shown && !lead) return { items: options.items, children: renderItem };
  const children = (
    <>
      {lead}
      <Collection items={shown ? shown.loose : options.items} dependencies={dependencies}>
        {renderItem}
      </Collection>
      {shown ? (
        <Collection items={shown.sections} dependencies={dependencies}>
          {renderSection}
        </Collection>
      ) : null}
    </>
  );
  return { items: undefined, children };
}
