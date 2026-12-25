'use client';

// What a list lets its tabs do, and the state its two renders share. React Aria builds the tabs'
// collection from a hidden render of the list, where the `TabsTrigger` components run, while the drawn list
// holds the collection state; state both renders need lives in `Tabs`, above them.

import {
  type ComponentType,
  createContext,
  type Dispatch,
  type RefObject,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Key, Orientation } from '../../core/props.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  createMenuController,
  type MenuController,
  useMenuController,
} from '../context-menu/context-menu.js';
import type { TabItemProps } from './tab.js';
import type { TabMenu } from './tab-menu.js';
import type { TabRemovalActions } from './tab-removal.js';
import type { TabRename } from './tab-rename.js';
import type { TabReorder } from './tab-reorder.js';

/** One tab in the list's collection. */
interface TabNode {
  key: Key;
  textValue: string;
  props?: unknown;
}

/** The collection and selection state of a drawn list, as the list's parts read it. */
export interface TabListModel {
  collection: Iterable<TabNode> & { getItem: (key: Key) => TabNode | null };
  selectedKey: Key | null;
  disabledKeys: ReadonlySet<Key>;
  setSelectedKey: (key: Key | null) => void;
  selectionManager: {
    focusedKey: Key | null;
    isFocused: boolean;
    isDisabled: (key: Key) => boolean;
    setFocusedKey: (key: Key | null) => void;
  };
}

/** State shared by the hidden and the drawn render of a `Tabs`' list. */
export interface TabsShared {
  orientation: Orientation;
  /** Disables every tab. */
  isDisabled: boolean;
  disabledKeys: ReadonlySet<Key>;
  /** The menu the list's tabs open. */
  controller: MenuController;
  /** The tab being renamed. */
  editingKey: Key | null;
  setEditingKey: Dispatch<(current: Key | null) => Key | null>;
  /** The tab being dragged, while a drag that started in the list (or its drag scope) is under way. */
  draggingKey: RefObject<Key | null>;
  /** Whether the list shares a drag scope with other lists, taking drops of their tabs. */
  isScoped: boolean;
  /** The tab whose menu was opened last, which the open menu acts on. */
  menuKey: RefObject<Key | null>;
  /** The collection state of the drawn list, for actions that run on an event. */
  stateRef: RefObject<TabListModel | null>;
  /** The tab the list is selecting in place of a selected one that left, while it does. */
  successorKey: RefObject<Key | null>;
  /** Tells the host of a selection by its collection key, when the list's state has nothing to tell. */
  reportRef: RefObject<(key: Key) => void>;
  /** The tab the list is selecting in place of a selected key it never held, while it does. */
  fallbackKey: RefObject<Key | null>;
  /** The tab whose panel focus went into last, also when it left with what held it. */
  focusedPanelKey: RefObject<Key | null>;
  /** Whether the host holds the selection (`selectedKey`). */
  isControlled: boolean;
}

/** What a list lets its tabs do, for the tabs inside it. */
export interface TabActions {
  removal: TabRemovalActions | null;
  /** The keyboard chords every tab of the list announces in `aria-keyshortcuts`. */
  keyShortcuts: string | undefined;
  rename: TabRename | null;
  reorder: TabReorder | null;
  menu: TabMenu;
  /** Draws a tab with what the list lets it do beyond being selected; `null` draws it plain. */
  Tab: ComponentType<TabItemProps & { id: Key }> | null;
}

interface TabsSharedOptions {
  orientation: Orientation;
  isDisabled: boolean;
  disabledKeys: Iterable<Key> | undefined;
  isControlled: boolean;
  /** Tells the host of a selection by its collection key. */
  report: (key: Key) => void;
}

/** Lists whose tabs drag between one another: they share the key of the tab being dragged. */
export interface TabDragScope {
  draggingKey: RefObject<Key | null>;
}

const idleController = createMenuController();

/** The drag scope of the lists inside it, set by a surface that moves tabs between lists. */
export const TabDragScopeContext = createContext<TabDragScope | null>(null);

/** The shared state of the enclosing `Tabs`. */
export const TabsSharedContext = createContext<TabsShared>({
  orientation: 'horizontal',
  isDisabled: false,
  disabledKeys: new Set(),
  controller: idleController,
  editingKey: null,
  setEditingKey: () => {},
  draggingKey: { current: null },
  isScoped: false,
  menuKey: { current: null },
  stateRef: { current: null },
  successorKey: { current: null },
  reportRef: { current: () => {} },
  fallbackKey: { current: null },
  focusedPanelKey: { current: null },
  isControlled: false,
});

/** The actions of a list whose tabs are only selected. */
export const plainTabActions: TabActions = {
  removal: null,
  keyShortcuts: undefined,
  rename: null,
  reorder: null,
  menu: {
    controller: idleController,
    isEnabled: false,
    getEntries: () => [],
    showFor: () => {},
    openKey: () => null,
    isAvailable: () => false,
  },
  Tab: null,
};

/** The actions of the enclosing list. */
export const TabActionsContext = createContext<TabActions>(plainTabActions);

/** The keys of the drawn list's tabs, in order. */
export function listTabKeys(shared: TabsShared): Key[] {
  const state = shared.stateRef.current;
  // The collection's own key list keeps the order the tabs were added in; walking it follows moves.
  return state ? [...state.collection].map((node) => node.key) : [];
}

/** The element of the tab `key` in a list. */
export function findTabElement(list: HTMLElement | null, key: Key): HTMLElement | undefined {
  const tabs = list ? [...list.querySelectorAll<HTMLElement>('[role="tab"]')] : [];
  return tabs.find((tab) => tab.getAttribute('data-key') === String(key));
}

/** Whether the tab `key` refuses focus, through the list's `disabledKeys` or with every tab. */
export function isTabDisabled(shared: TabsShared, key: Key): boolean {
  return shared.isDisabled || shared.disabledKeys.has(key);
}

/** Whether a tab refuses focus: on its own, through the list's `disabledKeys`, or with the list. */
export function useIsTabDisabled(key: Key | undefined, isDisabled: boolean | undefined): boolean {
  const shared = useContext(TabsSharedContext);
  return isDisabled === true || (key !== undefined && isTabDisabled(shared, key));
}

/**
 * Whether the tab `key` is in the drawn list and enabled, through the `Tabs`, the list's
 * `disabledKeys` or its own `isDisabled`, so the reader can act on it now.
 */
export function isTabAvailable(
  shared: TabsShared,
  key: Key,
  state: TabListModel | null = shared.stateRef.current,
): boolean {
  if (isTabDisabled(shared, key)) return false;
  return (
    !state || (state.collection.getItem(key) !== null && !state.selectionManager.isDisabled(key))
  );
}

/** Creates the state a `Tabs` shares with both renders of its list. */
export function useTabsShared({
  orientation,
  isDisabled,
  disabledKeys,
  isControlled,
  report,
}: TabsSharedOptions) {
  const controller = useMenuController();
  const [editingKey, setEditingKey] = useState<Key | null>(null);
  const scope = useContext(TabDragScopeContext);
  const ownDraggingKey = useRef<Key | null>(null);
  const draggingKey = scope?.draggingKey ?? ownDraggingKey;
  const isScoped = scope !== null;
  const menuKey = useRef<Key | null>(null);
  const stateRef = useRef<TabListModel | null>(null);
  const successorKey = useRef<Key | null>(null);
  const fallbackKey = useRef<Key | null>(null);
  const reportRef = useLatest(report);
  const focusedPanelKey = useRef<Key | null>(null);
  const disabled = useMemo(() => new Set(disabledKeys ?? []), [disabledKeys]);
  return useMemo<TabsShared>(
    () => ({
      orientation,
      isDisabled,
      disabledKeys: disabled,
      controller,
      editingKey,
      setEditingKey,
      draggingKey,
      isScoped,
      menuKey,
      stateRef,
      successorKey,
      reportRef,
      fallbackKey,
      focusedPanelKey,
      isControlled,
    }),
    [
      orientation,
      isDisabled,
      disabled,
      controller,
      editingKey,
      draggingKey,
      isScoped,
      reportRef,
      isControlled,
    ],
  );
}
