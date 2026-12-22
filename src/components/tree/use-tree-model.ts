'use client';

import { useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { useItemSnapshot } from '../../utils/memoize-collection.js';
import { readSizeProp } from '../../utils/number-props.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { readTreeChildren } from '../../utils/tree-reorder.js';
import { useIsClient } from '../../utils/use-is-client.js';
import { useKeySet } from '../../utils/use-key-set.js';
import { useTreeItemRenderer } from './tree-item.js';
import type {
  TreeItemData,
  TreeMarks,
  TreeProps,
  TreeSectionData,
  TreeSize,
} from './tree-props.js';
import { useTreeHandle } from './tree-reveal.js';
import { useTreeVirtualized } from './tree-virtualization.js';
import { useOwnerLoads, useRefreshOnExpand } from './use-tree-branches.js';
import { useTreeExpansion } from './use-tree-expansion.js';
import { useTreeFilter } from './use-tree-filter.js';
import { useTreeKeyDown } from './use-tree-key-down.js';
import { useTreeRename } from './use-tree-rename.js';
import { useTreeReorder } from './use-tree-reorder.js';
import { useTreeSelection } from './use-tree-selection.js';

const virtualRowHeights: Readonly<Record<TreeSize, number>> = { sm: 28, md: 32, lg: 40 };

/** Whether a mark is a glyph that every row reserves a place for. */
const isGlyphMark = (mark: string) => mark === 'dot' || mark === 'caret';

/** The marks the tree publishes, defaults filled. */
function toMarkData({ current = 'tint', selected = 'tint', new: fresh = 'dot' }: TreeMarks = {}) {
  return { currentMark: current, selectedMark: selected, newMark: fresh };
}

/** Whether every row reserves the place of a dot or caret marking the current or selected row. */
function hasStateGlyph(marks: TreeMarks | undefined): boolean {
  const { currentMark, selectedMark } = toMarkData(marks);
  return isGlyphMark(currentMark) || isGlyphMark(selectedMark);
}

/** A virtualized tree's row height (the size's own unless given), and none for one drawn in flow. */
function toRowHeight(virtualized: boolean, rowHeight: number | undefined, size: TreeSize) {
  return virtualized ? readSizeProp(rowHeight, virtualRowHeights[size], 'Tree rowHeight') : null;
}

/** These accessors and callbacks travel together to each rendered row. */
function splitTreeRows<T extends TreeItemData>({
  getTextValue,
  getChildren = readTreeChildren,
  hasChildItems,
  isItemPending,
  getHref,
  currentKey,
  isItemNew,
  getIcon,
  renderLabel,
  renderMeta,
  renderActions,
  onItemDoubleClick,
  itemMenu,
  onItemMenuAction,
  ...rest
}: TreeProps<T>) {
  const row = {
    getTextValue,
    getChildren,
    hasChildItems,
    isItemPending,
    getHref,
    currentKey,
    isItemNew,
    getIcon,
    renderLabel,
    renderMeta,
    renderActions,
    onItemDoubleClick,
    itemMenu,
    onItemMenuAction,
  };
  return { row, rest };
}

/** Separates the props that draw rows, the expansion, the root's own and React Aria's. */
function splitTreeProps<T extends TreeItemData>(props: TreeProps<T>) {
  const { row: accessors, rest } = splitTreeRows(props);
  const {
    items,
    getSection,
    marks,
    expandGlyph = 'chevron',
    expandedKeys,
    defaultExpandedKeys,
    onExpandedChange,
    persistKey,
    loadingState,
    emptyState,
    size = 'sm',
    variant = 'default',
    wrap = false,
    reorder,
    onItemKeyDown,
    onItemActivate,
    virtualized = false,
    rowHeight,
    className,
    ref,
    handleRef,
    disabledKeys,
    checkboxSelection,
    selectionPropagation,
    selectedKeys,
    defaultSelectedKeys,
    onSelectionChange,
    filterText,
    filter,
    onLoadChildren: _loader,
    refreshOnExpand: _refresh,
    onRename,
    canRename,
    ...aria
  } = rest;
  const row = { ...accessors, hasStateMark: hasStateGlyph(marks), expandGlyph };
  const expansion = { expandedKeys, defaultExpandedKeys, onExpandedChange, persistKey };
  const isLoading = loadingState !== undefined;
  const state = {
    items,
    isLoading,
    emptyState,
    reorder,
    onItemKeyDown,
    onItemActivate,
    disabledKeys,
  };
  const selection = { selectionPropagation, selectedKeys, defaultSelectedKeys, onSelectionChange };
  const features = { checkboxSelection, selection, filterText, filter, getSection };
  const data = {
    size,
    variant,
    expandGlyph,
    ...toMarkData(marks),
    wrap,
    loading: isLoading,
    virtualized,
    reordering: reorder !== undefined && !getSection,
    sectioned: getSection !== undefined,
  };
  const height = toRowHeight(virtualized, rowHeight, size);
  const root = { className, ref, handleRef, data, rowHeight: height };
  return { row, expansion, state, features, rename: { onRename, canRename }, root, aria };
}

/** The rows a tree that virtualizes draws on the server by default. */
const SERVER_ROW_COUNT = 20;

/**
 * The first `count` rows in reading order: top-level items and the children of expanded ones, each
 * expanded item's children cut where the count runs out. Collapsed items keep their children,
 * which draw no row.
 */
function takeTreeRows<T extends TreeItemData>(
  shown: { items: readonly T[]; getChildren: (item: T) => readonly T[] | undefined },
  expandedKeys: ReadonlySet<Key>,
  count: number,
) {
  const cut = new Map<T, readonly T[]>();
  let left = count;
  const take = (items: readonly T[]): T[] => {
    const taken: T[] = [];
    for (const item of items) {
      if (left <= 0) break;
      left -= 1;
      taken.push(item);
      const children = shown.getChildren(item);
      if (children && expandedKeys.has(item.id)) cut.set(item, take(children));
    }
    return taken;
  };
  const items = take(shown.items);
  const getChildren = (item: T) => cut.get(item) ?? shown.getChildren(item);
  return { items, getChildren };
}

/** The filtered rows, or the first `serverRowCount` of them where the tree draws no more. */
function useServerRows<T extends TreeItemData>(
  filtered: ReturnType<typeof useTreeFilter<T>>,
  expandedKeys: ReadonlySet<Key>,
  serverRowCount: number | undefined,
) {
  return useMemo(
    () =>
      serverRowCount === undefined
        ? filtered
        : takeTreeRows(filtered, expandedKeys, serverRowCount),
    [filtered, expandedKeys, serverRowCount],
  );
}

/**
 * The props with `virtualized` resolved, and the owner's loads: both read one index of the items.
 * A tree that virtualizes by itself measures its rows, so they keep the heights the stylesheet gives.
 */
function useResolvedProps<T extends TreeItemData>(options: TreeProps<T>) {
  const props = { ...options, items: useItemSnapshot(options.items) };
  const { loads, itemCount, branchState } = useOwnerLoads(props);
  // The server knows no viewport, so a virtualizer would draw no row there: a tree that virtualizes
  // draws its first rows in flow on the server and while hydrating (UIC-TREE-4.5).
  const isClient = useIsClient();
  const { isVirtualized: virtualizes, onFocusCapture } = useTreeVirtualized(props, itemCount);
  const virtualized = virtualizes && isClient;
  const serverRowCount =
    virtualizes && !isClient ? (props.serverRowCount ?? SERVER_ROW_COUNT) : undefined;
  const measuredRows = virtualized && props.virtualized === undefined && !props.rowHeight;
  const { serverRowCount: _given, ...rest } = props;
  return {
    resolved: { ...rest, virtualized },
    loads,
    branchState,
    serverRowCount,
    measuredRows,
    onFocusCapture,
  };
}

/** A section of the tree as it draws it: its heading and its top-level items, in order. */
export interface TreeShownSection<T> {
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
    // Item keys are URI-encoded, which never holds a colon.
    const id = `section:${toCollectionKey(section.id)}`;
    const group = sections.get(id) ?? { section, items: [] };
    group.items.push(item);
    sections.set(id, group);
  }
  return { loose, sections: [...sections].map(([id, group]) => ({ id, ...group })) };
}

/** The tree's rows under their sections, or null for a tree without sections. */
function useSections<T extends TreeItemData>(
  items: readonly T[],
  getSection: ((item: T) => TreeSectionData | undefined) | undefined,
) {
  return useMemo(() => (getSection ? groupSections(items, getSection) : null), [items, getSection]);
}

/** Everything the tree draws from its props: the rows shown, their selection and their keys. */
export function useTreeModel<T extends TreeItemData>(props: TreeProps<T>) {
  const { resolved, loads, branchState, serverRowCount, ...virtual } = useResolvedProps(props);
  const { row, expansion: expansionOptions, state, features, ...parts } = splitTreeProps(resolved);
  const { getTextValue, getChildren: getAllChildren } = row;
  const filtered = useTreeFilter({
    items: state.items,
    getChildren: getAllChildren,
    getTextValue,
    filterText: features.filterText,
    filter: features.filter,
    expansion: useTreeExpansion(expansionOptions),
  });
  const { expansion } = filtered;
  useRefreshOnExpand(expansion.expandedKeys, props.refreshOnExpand ? loads : null, branchState);
  const { items, getChildren } = useServerRows(filtered, expansion.expandedKeys, serverRowCount);
  // A sectioned tree does not reorder (UIC-TREE-8.1).
  const reorder = features.getSection ? undefined : state.reorder;
  const disabledKeys = useKeySet(state.disabledKeys);
  const selection = useTreeSelection({
    ...features.selection,
    selectionMode: parts.aria.selectionMode,
    items: state.items,
    getChildren: getAllChildren,
    disabledKeys,
    // The filter hands back the items themselves while it hides nothing.
    shown: items === state.items ? null : { items, getChildren },
  });
  const rename = useTreeRename({ ...parts.rename, getTextValue, items, getChildren, disabledKeys });
  const { reordering, dragAndDrop } = useTreeReorder({
    items,
    reorder,
    disabledKeys,
    expansion,
    getChildren,
    getTextValue,
  });
  const keys = useTreeKeyDown({ ...state, onAction: parts.aria.onAction, reordering, rename });
  const renderItem = useTreeItemRenderer({
    ...row,
    getChildren,
    reordering,
    registerRow: keys.registerRow,
    checkboxSelection: features.checkboxSelection ?? false,
    isIndeterminate: selection.isIndeterminate,
    rename,
    loads,
  });
  const shown = useSections(items, features.getSection);
  const dependencies = useMemo(() => [renderItem], [renderItem]);
  const reveal = useTreeHandle(parts.root.handleRef, {
    all: { items: state.items, getChildren: getAllChildren },
    shown: { items, getChildren },
    expandedKeys: expansion.expandedKeys,
    isVirtualized: parts.root.rowHeight !== null,
    ref: parts.root.ref,
    loads,
  });
  return {
    ...parts,
    root: {
      ...parts.root,
      ...reveal,
      onFocusCapture: virtual.onFocusCapture,
      data: { ...parts.root.data, measuredRows: virtual.measuredRows },
    },
    state: { ...state, disabledKeys },
    items,
    shown,
    expansion,
    selection,
    reordering,
    dragAndDrop,
    keys,
    renderItem,
    dependencies,
  };
}
