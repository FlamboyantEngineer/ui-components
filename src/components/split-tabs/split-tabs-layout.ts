// The layout of a split tabs surface as plain data, and the pure moves that change it. Every move
// returns a new layout and leaves the one it was given as it was.

import type { Key, Orientation } from '../../core/props.js';

/** One view: a row of tabs and the panel of its selected tab. */
export interface SplitTabsGroup {
  type: 'group';
  /** The view's identity, unique in the layout. */
  id: string;
  /** The keys of the view's tabs, in order. A key belongs to one view. */
  tabs: readonly Key[];
  /** The view's selected tab. Defaults to its first tab. */
  selectedKey?: Key | undefined;
}

/** Views side by side (`horizontal`) or stacked (`vertical`), with a splitter between each pair. */
export interface SplitTabsSplit {
  type: 'split';
  /** The split's identity, unique in the layout. */
  id: string;
  orientation: Orientation;
  /** Two or more views or splits. */
  children: readonly SplitTabsNode[];
  /** Each child's share of the split in percent. Defaults to equal shares. */
  sizes?: readonly number[] | undefined;
}

/** A view or a split of views. */
export type SplitTabsNode = SplitTabsGroup | SplitTabsSplit;

/** Where a moved tab lands. */
export type SplitTabsDrop =
  /** Beside a tab of a view. */
  | { type: 'tab'; targetKey: Key; position: 'before' | 'after' }
  /** At the end of a view's tabs. */
  | { type: 'group'; groupId: string }
  /** In a new view on one side of a view, splitting it along `orientation`. */
  | { type: 'split'; groupId: string; orientation: Orientation; position: 'before' | 'after' };

/** A request to move the tab `key` to `drop`. */
export interface SplitTabsMove {
  key: Key;
  drop: SplitTabsDrop;
}

/** The views of a layout, in reading order. */
export function listSplitTabsGroups(node: SplitTabsNode): SplitTabsGroup[] {
  return node.type === 'group' ? [node] : node.children.flatMap(listSplitTabsGroups);
}

/** The view that holds the tab `key`, if any. */
export function findSplitTabsGroup(node: SplitTabsNode, key: Key): SplitTabsGroup | undefined {
  return listSplitTabsGroups(node).find((group) => group.tabs.includes(key));
}

/** The tab a view shows: its selected tab when it holds it, else its first tab. */
export function resolveSplitTabsSelection(group: SplitTabsGroup): Key | undefined {
  const { selectedKey, tabs } = group;
  return selectedKey !== undefined && tabs.includes(selectedKey) ? selectedKey : tabs[0];
}

function listIds(node: SplitTabsNode): string[] {
  return node.type === 'group' ? [node.id] : [node.id, ...node.children.flatMap(listIds)];
}

/** An id that `node` does not use yet, made from `base`. */
function createId(node: SplitTabsNode, base: string): string {
  const used = new Set(listIds(node));
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

/** Applies `change` to every view, keeping each node that `change` leaves as it was. */
function mapGroups(
  node: SplitTabsNode,
  change: (group: SplitTabsGroup) => SplitTabsNode,
): SplitTabsNode {
  if (node.type === 'group') return change(node);
  const children = node.children.map((child) => mapGroups(child, change));
  return children.every((child, index) => child === node.children[index])
    ? node
    : { ...node, children };
}

/** The tab a view selects once its selected tab `key` leaves: the one after it, else the one before. */
function selectAfterLeaving(group: SplitTabsGroup, key: Key): Key | undefined {
  const index = group.tabs.indexOf(key);
  return group.tabs[index + 1] ?? group.tabs[index - 1];
}

function withoutTab(group: SplitTabsGroup, key: Key): SplitTabsGroup {
  if (!group.tabs.includes(key)) return group;
  const selected = resolveSplitTabsSelection(group);
  return {
    ...group,
    tabs: group.tabs.filter((tab) => tab !== key),
    selectedKey: selected === key ? selectAfterLeaving(group, key) : selected,
  };
}

/** The equal shares of `count` children, in percent. */
function equalSizes(count: number): number[] {
  return Array.from({ length: count }, () => 100 / count);
}

function sizesOf(split: SplitTabsSplit): number[] {
  const { sizes, children } = split;
  return sizes?.length === children.length ? [...sizes] : equalSizes(children.length);
}

/** The children of `split` left once `index` goes, its share given to a neighbour. */
function removeChild(split: SplitTabsSplit, index: number): SplitTabsSplit {
  const sizes = sizesOf(split);
  const [freed = 0] = sizes.splice(index, 1);
  const neighbour = Math.max(0, index - 1);
  sizes[neighbour] = (sizes[neighbour] ?? 0) + freed;
  return { ...split, children: split.children.filter((_, at) => at !== index), sizes };
}

/** Folds a child split of the same orientation into its parent, scaling its shares. */
function flattenChildren(split: SplitTabsSplit): SplitTabsSplit {
  const sizes = sizesOf(split);
  const children: SplitTabsNode[] = [];
  const flat: number[] = [];
  split.children.forEach((child, index) => {
    const share = sizes[index] ?? 0;
    if (child.type === 'split' && child.orientation === split.orientation) {
      children.push(...child.children);
      flat.push(...sizesOf(child).map((size) => (size * share) / 100));
    } else {
      children.push(child);
      flat.push(share);
    }
  });
  return children.length === split.children.length ? split : { ...split, children, sizes: flat };
}

/**
 * Drops empty views and splits left with one child. The root view stays, empty or not, so a
 * layout always has a view to show.
 */
function pruneLayout(node: SplitTabsNode): SplitTabsNode | null {
  if (node.type === 'group') return node.tabs.length > 0 ? node : null;
  let split: SplitTabsSplit = node;
  for (let index = split.children.length - 1; index >= 0; index -= 1) {
    const child = split.children[index];
    const kept = child ? pruneLayout(child) : null;
    if (kept === null) split = removeChild(split, index);
    else if (kept !== child) {
      split = {
        ...split,
        children: split.children.map((item, at) => (at === index ? kept : item)),
      };
    }
  }
  if (split.children.length === 0) return null;
  if (split.children.length === 1) return split.children[0] ?? null;
  return flattenChildren(split);
}

function pruneRoot(node: SplitTabsNode, fallback: SplitTabsGroup): SplitTabsNode {
  return pruneLayout(node) ?? { ...fallback, tabs: [], selectedKey: undefined };
}

function insertBeside(group: SplitTabsGroup, key: Key, drop: SplitTabsDrop): SplitTabsGroup {
  if (drop.type === 'group') return { ...group, tabs: [...group.tabs, key], selectedKey: key };
  if (drop.type !== 'tab' || !group.tabs.includes(drop.targetKey)) return group;
  const at = group.tabs.indexOf(drop.targetKey) + (drop.position === 'after' ? 1 : 0);
  return {
    ...group,
    tabs: [...group.tabs.slice(0, at), key, ...group.tabs.slice(at)],
    selectedKey: key,
  };
}

/** Splits the view `drop.groupId` to put a new view holding `key` on one side of it. */
function splitBeside(options: {
  layout: SplitTabsNode;
  key: Key;
  drop: Extract<SplitTabsDrop, { type: 'split' }>;
}): SplitTabsNode {
  const { layout, key, drop } = options;
  const added: SplitTabsGroup = {
    type: 'group',
    id: createId(layout, drop.groupId),
    tabs: [key],
    selectedKey: key,
  };
  const splitId = createId(layout, `${drop.groupId}-split`);
  return mapGroups(layout, (group) => {
    if (group.id !== drop.groupId) return group;
    const children = drop.position === 'before' ? [added, group] : [group, added];
    return { type: 'split', id: splitId, orientation: drop.orientation, children, sizes: [50, 50] };
  });
}

function isTargetGroup(group: SplitTabsGroup, drop: SplitTabsDrop): boolean {
  return drop.type === 'tab' ? group.tabs.includes(drop.targetKey) : group.id === drop.groupId;
}

/** Whether `move` changes `layout`: the tab exists, its landing exists and differs from where it is. */
export function canMoveSplitTab(layout: SplitTabsNode, move: SplitTabsMove): boolean {
  const { key, drop } = move;
  const source = findSplitTabsGroup(layout, key);
  const target = listSplitTabsGroups(layout).find((group) => isTargetGroup(group, drop));
  if (!source || !target) return false;
  if (drop.type === 'split') return source !== target || source.tabs.length > 1;
  if (drop.type === 'group') return source !== target;
  if (drop.targetKey === key) return false;
  if (source !== target) return true;
  const from = source.tabs.indexOf(key);
  const to = source.tabs.indexOf(drop.targetKey);
  return to - from !== (drop.position === 'before' ? 1 : -1);
}

/**
 * Moves a tab within its view, to another view or into a new view beside one, selecting it where
 * it lands. A view left without tabs closes and gives its room to a neighbour. A move that
 * changes nothing returns `layout` itself.
 */
export function moveSplitTab(layout: SplitTabsNode, move: SplitTabsMove): SplitTabsNode {
  if (!canMoveSplitTab(layout, move)) return layout;
  const { key, drop } = move;
  const fallback = listSplitTabsGroups(layout)[0];
  const taken = mapGroups(layout, (group) => withoutTab(group, key));
  const placed =
    drop.type === 'split'
      ? splitBeside({ layout: taken, key, drop })
      : mapGroups(taken, (group) =>
          isTargetGroup(group, drop) ? insertBeside(group, key, drop) : group,
        );
  return fallback ? pruneRoot(placed, fallback) : placed;
}

/** Removes the tabs `keys` from their views, closing the views they empty. */
export function removeSplitTabs(layout: SplitTabsNode, keys: readonly Key[]): SplitTabsNode {
  const fallback = listSplitTabsGroups(layout)[0];
  const removed = keys.reduce<SplitTabsNode>(
    (node, key) => mapGroups(node, (group) => withoutTab(group, key)),
    layout,
  );
  if (removed === layout || !fallback) return layout;
  return pruneRoot(removed, fallback);
}

/** Selects the tab `key` in its view. */
export function selectSplitTab(layout: SplitTabsNode, key: Key): SplitTabsNode {
  return mapGroups(layout, (group) =>
    group.tabs.includes(key) && resolveSplitTabsSelection(group) !== key
      ? { ...group, selectedKey: key }
      : group,
  );
}

/** Sets the shares of the split `id`'s children. */
export function resizeSplitTabs(
  layout: SplitTabsNode,
  resize: { id: string; sizes: readonly number[] },
): SplitTabsNode {
  if (layout.type === 'group') return layout;
  if (layout.id === resize.id) return { ...layout, sizes: [...resize.sizes] };
  const children = layout.children.map((child) => resizeSplitTabs(child, resize));
  return children.every((child, index) => child === layout.children[index])
    ? layout
    : { ...layout, children };
}

/** The children's shares of a split, in percent. */
export function resolveSplitTabsSizes(split: SplitTabsSplit): number[] {
  return sizesOf(split);
}
