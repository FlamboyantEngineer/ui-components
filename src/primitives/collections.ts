'use client';

// Collections, selection, lists, grids, trees, tables, tags and virtualization.

import {
  type ComponentProps,
  createElement,
  type ReactElement,
  type Ref,
  type RefAttributes,
  type RefCallback,
  useContext,
  useMemo,
} from 'react';
import {
  Cell as AriaCell,
  CollectionRendererContext,
  Column as AriaColumn,
  GridList as AriaGridList,
  GridListItem as AriaGridListItem,
  type GridListItemProps,
  type GridListProps,
  type Key,
  ListBox as AriaListBox,
  type ListBoxProps,
  Menu as AriaMenu,
  type MenuProps,
  Row as AriaRow,
  type RowProps,
  Table as AriaTable,
  type TableProps,
  TagList as AriaTagList,
  type TagListProps,
  Tree as AriaTree,
  type TreeProps,
} from 'react-aria-components';
import { SelectionManager } from 'react-stately/private/selection/SelectionManager';
import { containsComposed, getDeepActiveElement } from '../utils/composed-focus.js';
import { isTextEntryTarget } from '../utils/is-editable-target.js';
import { isHTMLElement } from '../utils/is-element.js';
import { usePrimaryKeysRender } from '../utils/primary-action-keys.js';
export { useGridListItem } from 'react-aria';
export { createHideableComponent } from 'react-aria/private/collections/Hidden';
export type {
  CellRenderProps,
  CollectionRenderer,
  Key,
  Layout,
  Selection,
  SortDescriptor,
  TreeItemContentRenderProps,
  TreeItemRenderProps,
  TreeLoadMoreItemRenderProps,
} from 'react-aria-components';
export {
  Collection,
  CollectionBuilder,
  CollectionRendererContext,
  ColumnResizer,
  createLeafComponent,
  DefaultCollectionRenderer,
  GridLayout,
  GridListHeader,
  GridListLoadMoreItem,
  GridListSection,
  LayoutInfo,
  ListBoxContext,
  ListBoxItem,
  ListBoxLoadMoreItem,
  ListBoxSection,
  ListLayout,
  ListStateContext,
  Rect,
  ResizableTableContainer,
  SelectionIndicator,
  SelectionIndicatorContext,
  Size,
  TableBody,
  TableColumnResizeStateContext,
  TableFooter,
  TableHeader,
  TableLayout,
  TableLoadMoreItem,
  TableStateContext,
  Tag,
  TagGroup,
  TreeHeader,
  TreeItem,
  TreeItemContent,
  TreeLoadMoreItem,
  TreeSection,
  Virtualizer,
  WaterfallLayout,
} from 'react-aria-components';
export type { ITableCollection, ListState, Node } from 'react-stately';
// The collection node a leaf item builds, and the shared hidden description an item names by id.
// `TagRow` builds its tags from them (src/components/tag-group/tag-row.tsx).
export { ItemNode } from 'react-aria/private/collections/BaseCollection';
export { useDescription } from 'react-aria/private/utils/useDescription';

// Home, End, Page Up and Page Down move focus in every selectable collection. React Aria 3.53
// leaves the browser default on for them unless the move also selects, so a collection in the
// page's own scroll scrolled the page and the focused item left the screen (UIC-PRIMITIVES-3.1).
// Each collection below marks its element; one listener per document, after React's handlers,
// prevents the default for those keys when they reach it from inside a marked collection and no
// handler took them. A handler that keeps the default (a text control stops the key) is untouched.
// The page no longer scrolls to the item focus moved to, so once the collection has drawn it, an
// item outside the window is brought into view by the least scrolling (a table's summary row at
// the foot of a tall table, say). React Aria 3.54 handles the keys itself; drop this when that
// version is pinned.
const PAGE_KEYS = new Set(['Home', 'End', 'PageUp', 'PageDown']);
const collections = new WeakSet<EventTarget>();
const listening = new WeakSet<Document>();
function keepPageStill(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey || !PAGE_KEYS.has(event.key)) return;
  // At the document an event from inside a shadow root targets its host; the path starts at the
  // element the key was pressed on.
  const path = event.composedPath();
  if (isTextEntryTarget(path[0] ?? event.target)) return;
  const collection = path.find((node) => collections.has(node));
  if (!isHTMLElement(collection)) return;
  event.preventDefault();
  const view = collection.ownerDocument.defaultView;
  view?.requestAnimationFrame(() => revealFocusedItem(collection, view));
}

/** Scrolls the focused item of `collection` into the window, if it lies outside it. */
function revealFocusedItem(collection: HTMLElement, view: Window) {
  const focused = getDeepActiveElement(collection.ownerDocument);
  if (!focused || !containsComposed(collection, focused)) return;
  const rect = focused.getBoundingClientRect();
  const isOutside =
    rect.top < 0 || rect.bottom > view.innerHeight || rect.left < 0 || rect.right > view.innerWidth;
  if (isOutside) focused.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function markCollection(element: HTMLElement | null) {
  if (!element) return undefined;
  const document = element.ownerDocument;
  if (!listening.has(document)) {
    listening.add(document);
    document.addEventListener('keydown', keepPageStill);
  }
  collections.add(element);
  return () => {
    collections.delete(element);
  };
}

function setRef<T>(ref: Ref<T> | undefined, value: T | null): (() => void) | undefined {
  if (typeof ref === 'function') {
    const cleanup = ref(value);
    return typeof cleanup === 'function' ? cleanup : () => ref(null);
  }
  if (ref) {
    ref.current = value;
    return () => {
      ref.current = null;
    };
  }
  return undefined;
}

/** The caller's ref plus the mark that keeps the page still on the collection's paging keys. */
function useCollectionRef<T extends HTMLElement>(ref: Ref<T> | undefined): RefCallback<T> {
  return useMemo(
    () => (element: T | null) => {
      const unmark = markCollection(element);
      const unset = setRef(ref, element);
      return () => {
        unmark?.();
        unset?.();
      };
    },
    [ref],
  );
}

// Reading every key a "select all" stands for. React Stately 3.51 has two faults in it: it walks a
// section's items in a nested call that runs on into every later section, so each further section
// doubles the work (25 sections took minutes), and it builds the whole set anew for each selected
// row a reordering collection asks about, so a table of 2,000 rows froze for 17 seconds
// (UIC-PRIMITIVES-3.9). Here the keys are read in one pass, since `getKeyAfter` already goes through
// sections, and once for each manager, which React Aria makes anew whenever its collection or its
// selection changes. It has no public seam for either, so its prototype is patched; drop this when
// a pinned version mends both.
const selectAllKeys = new WeakMap<SelectionManager, Set<Key>>();

function readSelectAllKeys(manager: SelectionManager): Set<Key> {
  const known = selectAllKeys.get(manager);
  if (known) return known;
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- React Stately's declaration drops a private field's type; it holds a collection or null
  const full: SelectionManager['collection'] | null = manager['fullCollection'];
  const collection = full ?? manager.collection;
  const keys = new Set<Key>();
  for (let key = collection.getFirstKey(); key !== null; key = collection.getKeyAfter(key)) {
    const isItem = collection.getItem(key)?.type === 'item';
    // oxlint-disable-next-line typescript/no-unsafe-call -- React Stately's declaration drops a private method's type; it answers whether the key can be selected
    if (isItem && manager['canSelectItemIn'](key, collection)) keys.add(key);
  }
  selectAllKeys.set(manager, keys);
  return keys;
}

Object.defineProperties(SelectionManager.prototype, {
  getSelectAllKeys: {
    configurable: true,
    value(this: SelectionManager) {
      return [...readSelectAllKeys(this)];
    },
  },
  selectedKeys: {
    configurable: true,
    get(this: SelectionManager) {
      return this.rawSelection === 'all' ? readSelectAllKeys(this) : this.rawSelection;
    },
  },
});

export function GridList<T>({
  ref,
  ...props
}: GridListProps<T> & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaGridList<T>, { ...props, ref: useCollectionRef(ref) });
}

export function ListBox<T>({
  ref,
  ...props
}: ListBoxProps<T> & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaListBox<T>, { ...props, ref: useCollectionRef(ref) });
}

export function Menu<T>({
  ref,
  ...props
}: MenuProps<T> & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaMenu<T>, { ...props, ref: useCollectionRef(ref) });
}

export function TagList<T>({
  ref,
  ...props
}: TagListProps<T> & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaTagList<T>, { ...props, ref: useCollectionRef(ref) });
}

export function Tree<T>({
  ref,
  ...props
}: TreeProps<T> & RefAttributes<HTMLDivElement>): ReactElement {
  return createElement(AriaTree<T>, { ...props, ref: useCollectionRef(ref) });
}

export function Table({
  ref,
  ...props
}: TableProps & RefAttributes<HTMLDivElement | HTMLTableElement>): ReactElement {
  return createElement(AriaTable, { ...props, ref: useCollectionRef(ref) });
}

// Rows, cells and column headers take Enter as a press. In a dialog they leave Control+Enter to the
// dialog's primary action (UIC-PRIMITIVES-3.6).

export function GridListItem<T>(
  props: GridListItemProps<T> & RefAttributes<HTMLDivElement>,
): ReactElement {
  const keys = usePrimaryKeysRender(props.render, (item) => createElement('div', item));
  return createElement(AriaGridListItem<T>, { ...props, ...keys });
}

/** A table element as React Aria draws it: a `div` in a virtualized table, else `tag`. */
function TableElement({
  tag,
  props,
}: {
  tag: 'tr' | 'td' | 'th';
  props: ComponentProps<'tr' | 'td' | 'th' | 'div'>;
}): ReactElement {
  const { isVirtualized } = useContext(CollectionRendererContext);
  return createElement(isVirtualized ? 'div' : tag, props);
}

export function Row<T>(
  props: RowProps<T> & RefAttributes<HTMLDivElement | HTMLTableRowElement>,
): ReactElement {
  const keys = usePrimaryKeysRender(props.render, (row) =>
    createElement(TableElement, { tag: 'tr', props: row }),
  );
  return createElement(AriaRow<T>, { ...props, ...keys });
}

export function Cell(props: ComponentProps<typeof AriaCell>): ReactElement {
  const keys = usePrimaryKeysRender(props.render, (cell) =>
    createElement(TableElement, { tag: 'td', props: cell }),
  );
  return createElement(AriaCell, { ...props, ...keys });
}

export function Column(props: ComponentProps<typeof AriaColumn>): ReactElement {
  const keys = usePrimaryKeysRender(props.render, (column) =>
    createElement(TableElement, { tag: 'th', props: column }),
  );
  return createElement(AriaColumn, { ...props, ...keys });
}
