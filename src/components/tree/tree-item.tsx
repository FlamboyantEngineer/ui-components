'use client';

import { type JSX, type ReactElement, type ReactNode, useCallback } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import {
  Collection,
  TreeItem,
  TreeItemContent,
  type TreeItemContentRenderProps,
  TreeLoadMoreItem,
} from '../../primitives/index.js';
import { dropScriptUrl } from '../../utils/safe-url.js';
import { keepTextControlKeys } from '../../utils/text-control-keys.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
import { EmptyState } from '../empty-state/empty-state.js';
import type { TreeDraftModel } from './tree-draft.js';
import { treeHooks as hooks } from './tree-hooks.js';
import { getLevelStyle } from './tree-level.js';
import type { TreeExpandGlyph, TreeItemData, TreeProps, TreeStatus } from './tree-props.js';
import { type RowContentOptions, TreeRowContent, type TreeRowValues } from './tree-row.js';
import { renderTreeRowActions, type TreeRowActions } from './tree-row-actions.js';
import {
  isCurrentRow,
  isRowMovable,
  type TreeRowStore,
  useTreeRowState,
  useTreeRowStore,
} from './tree-row-states.js';
import type { TreeExpansionMenu } from './use-tree-expansion-menu.js';
import type { TreeKeyDown } from './use-tree-key-down.js';
import type { TreeLoads } from './use-tree-loads.js';
import type { TreeRename } from './use-tree-rename.js';
import type { TreeReorder } from './use-tree-reorder.js';

/** The props and tree state that draw each row. */
export interface TreeRowOptions<T extends TreeItemData> extends Pick<
  TreeProps<T>,
  | 'getTextValue'
  | 'hasChildItems'
  | 'isItemPending'
  | 'getHref'
  | 'currentKey'
  | 'isItemNew'
  | 'getIcon'
  | 'renderLabel'
  | 'renderMeta'
  | 'renderActions'
  | 'renderLeadingActions'
  | 'getStatus'
  | 'itemMenu'
  | 'onItemDoubleClick'
  | 'onItemMenuAction'
> {
  /** Children of an item. */
  getChildren: (item: T) => readonly T[] | undefined;
  /** The expand button's glyphs. */
  expandGlyph: TreeExpandGlyph;
  /** Reordering, while the tree is reorderable. */
  reordering: TreeReorder | null;
  /** Records which item a row element draws. */
  registerRow: TreeKeyDown<T>['registerRow'];
  /** Whether rows draw a selection checkbox while the tree selects. */
  checkboxSelection: boolean;
  /** Whether a row holds some but not all selected descendants. */
  isIndeterminate: (key: Key) => boolean;
  /** In-place renaming, while the owner takes renames. */
  rename: TreeRename<T> | null;
  /** Loading children on demand, while the owner loads them. */
  loads: TreeLoads | null;
  /** Whether every row reserves the place of a dot or caret marking the current or selected row. */
  hasStateMark: boolean;
  /** Expand all and Collapse all, while the tree offers them. */
  expansionMenu: TreeExpansionMenu | null;
  /** The new item's row, while the owner holds a draft. */
  draft: TreeDraftModel | null;
}

/** A row's description: that it is new, then what its status dot says. */
function joinDescriptions(isNew: string | undefined, status: TreeStatus | null | undefined) {
  return [isNew, status?.description].filter(Boolean).join(', ') || undefined;
}

/** What a row element marks on top of React Aria's props. */
interface RowElementOptions<T extends TreeItemData> extends TreeRowActions<T> {
  /** Only the drag handle starts a pointer drag: the row element is not `draggable` itself. */
  isHandleDrag: boolean;
  /** The row's description while the owner marks it as new. */
  /** The row's description: that it is new, then what its status dot says. */
  description: string | undefined;
  isNew: boolean;
  href: string | undefined;
  keyShortcuts: string | undefined;
}

function toItemState(values: TreeItemContentRenderProps, isNew: boolean): TreeRowValues {
  const { isExpanded, hasChildItems, level, isSelected, isDisabled, isFocusVisible } = values;
  return { isExpanded, hasChildItems, level, isSelected, isDisabled, isFocusVisible, isNew };
}

/**
 * The row element: React Aria's props, without its drag handlers when the row cannot move, plus
 * the current, mixed and new row marks and the keyboard moves a movable row announces. It reads
 * its own row states, so a change to another row's leaves it alone.
 */
function TreeRowElement<T extends TreeItemData>(props: {
  domProps: JSX.IntrinsicElements['div'];
  options: RowElementOptions<T>;
}) {
  const {
    item: { id: itemKey },
    store,
    isHandleDrag,
    href,
    keyShortcuts,
    description,
    isNew,
  } = props.options;
  const isCurrent = useTreeRowState(store, (states) => isCurrentRow(states.currentKey, itemKey));
  const isIndeterminate = useTreeRowState(store, (states) => states.isIndeterminate(itemKey));
  const isMovable = useTreeRowState(store, (states) => isRowMovable(states, itemKey));
  const busy = useTreeRowState(store, (states) => states.loads?.isLoading(itemKey));
  const { draggable, onDragStart, onDrag, onDragEnd, ...others } = props.domProps;
  // With handle drags the row is draggable only while its handle is pressed (armHandleDrag).
  const drag = isHandleDrag
    ? { onDragStart, onDrag, onDragEnd }
    : { draggable, onDragStart, onDrag, onDragEnd };
  const kept = keepTextControlKeys(others);
  return renderTreeRowActions(props.options, {
    ...(isMovable ? { ...kept, ...drag } : kept),
    'data-current': isCurrent || undefined,
    'data-indeterminate': isIndeterminate || undefined,
    'data-new': isNew || undefined,
    'aria-description': description,
    'aria-busy': busy || undefined,
    'aria-current': isCurrent ? (href ? 'page' : true) : undefined,
    'aria-keyshortcuts': isMovable ? keyShortcuts : undefined,
  });
}

function createRowElement<T extends TreeItemData>(options: RowElementOptions<T>) {
  return (domProps: JSX.IntrinsicElements['div']) => (
    <TreeRowElement domProps={domProps} options={options} />
  );
}

/**
 * The loading row below an expanded row whose children are not loaded yet. With `onLoadMore` it
 * asks for them once it is in view (React Aria's loading sentinel).
 */
function TreeLoaderRow<T>(props: { itemKey: Key; isPending: boolean; store: TreeRowStore<T> }) {
  const { itemKey, store } = props;
  const strings = useText(commonStrings);
  const isLoading = useTreeRowState(store, (states) => states.loads?.isLoading(itemKey) ?? false);
  // A branch loads once: not again after it loaded or failed (the row then offers a retry).
  const canLoad = useTreeRowState(
    store,
    ({ loads }) => loads !== null && !loads.hasLoaded(itemKey) && !loads.errorOf(itemKey),
  );
  return (
    <TreeLoadMoreItem
      className={hooks.slotClass('loader')}
      style={getLevelStyle}
      isLoading={props.isPending || isLoading}
      onLoadMore={canLoad ? () => store.get().loads?.load(itemKey) : undefined}
    >
      <EmptyState variant="loading" size="sm" description={strings.loading} />
    </TreeLoadMoreItem>
  );
}

/** The notice an empty tree shows: a loading notice while loading, else the caller's message. */
export function TreeEmptyState(props: { isLoading: boolean; emptyState: ReactNode }) {
  const strings = useText(commonStrings);
  return (
    <EmptyState
      variant={props.isLoading ? 'loading' : 'empty'}
      size="sm"
      description={props.isLoading ? strings.loading : props.emptyState}
      className={hooks.slotClass('empty')}
    />
  );
}

/** The options every row's content reads, kept while none of them changes. */
function useRowContentOptions<T extends TreeItemData>(
  options: TreeRowOptions<T>,
  store: TreeRowStore<T>,
) {
  const { getTextValue, getIcon, renderLabel, renderMeta, renderActions, expandGlyph } = options;
  const { checkboxSelection, hasStateMark, renderLeadingActions, getStatus } = options;
  return useShallowStable<RowContentOptions<T>>({
    getTextValue,
    getIcon,
    renderLabel,
    renderMeta,
    renderActions,
    renderLeadingActions,
    getStatus,
    expandGlyph,
    checkboxSelection,
    hasStateMark,
    hasReorder: options.reordering !== null,
    store,
  });
}

/** The row states the rows subscribe to, out of the options. */
function useRowStore<T extends TreeItemData>(options: TreeRowOptions<T>) {
  const { currentKey, isIndeterminate, rename, loads, expansionMenu, reordering } = options;
  const canMove = reordering?.isMovable;
  return useTreeRowStore<T>({ currentKey, isIndeterminate, rename, loads, canMove, expansionMenu });
}

/** Actions shared by mounted rows, including keyboard shortcuts for moving one. */
function useRowActions<T extends TreeItemData>({
  itemMenu,
  onItemMenuAction,
  onItemDoubleClick,
  reordering,
}: TreeRowOptions<T>) {
  return useShallowStable({
    itemMenu,
    onItemMenuAction,
    onItemDoubleClick,
    keyShortcuts: reordering?.keyShortcuts,
    isHandleDrag: reordering?.isHandleDrag ?? false,
  });
}

/** The new item's row, which comes first under its parent (UIC-TREE-10.1). */
const findDraftRow = (draft: TreeDraftModel | null, key: Key) =>
  draft?.parentId === key ? draft.element : null;

/**
 * Draws an item as a row with its loaded children nested below it, or with a loading row when it
 * has children that are not loaded yet.
 */
export function useTreeItemRenderer<T extends TreeItemData>(
  options: TreeRowOptions<T>,
): (item: T) => ReactElement {
  const { getTextValue, getChildren, hasChildItems, isItemPending, getHref } = options;
  const { registerRow, isItemNew, getStatus, draft } = options;
  const actions = useRowActions(options);
  const newDescription = useText(commonStrings).treeItemNew;
  const store = useRowStore(options);
  const content = useRowContentOptions(options, store);
  return useCallback(
    function renderItem(item: T): ReactElement {
      const children = getChildren(item) ?? [];
      const isLazy = children.length === 0 && (hasChildItems?.(item) ?? false);
      const draftRow = findDraftRow(draft, item.id);
      const href = dropScriptUrl(getHref?.(item));
      const isNew = isItemNew?.(item) ?? false;
      const rowElement = {
        item,
        ...actions,
        store,
        isNew,
        description: joinDescriptions(isNew ? newDescription : undefined, getStatus?.(item)),
        href,
      };
      return (
        <TreeItem
          id={toCollectionKey(item.id)}
          textValue={getTextValue(item)}
          href={href}
          hasChildItems={isLazy || undefined}
          className={hooks.slotClass('item')}
          style={getLevelStyle}
          render={createRowElement(rowElement)}
          ref={(node: HTMLDivElement | null) => registerRow(node, item)}
        >
          <TreeItemContent>
            {(values) => (
              <TreeRowContent
                item={item}
                values={toItemState(values, isNew)}
                hasCheckbox={content.checkboxSelection && values.selectionMode !== 'none'}
                options={content}
              />
            )}
          </TreeItemContent>
          {draftRow}
          {children.length > 0 ? (
            // React Aria caches rendered items until a dependency changes: the render function is one.
            <Collection items={children} dependencies={[renderItem]}>
              {renderItem}
            </Collection>
          ) : null}
          {isLazy ? (
            <TreeLoaderRow
              itemKey={item.id}
              isPending={isItemPending?.(item) ?? false}
              store={store}
            />
          ) : null}
        </TreeItem>
      );
    },
    [
      getChildren,
      actions,
      hasChildItems,
      isItemPending,
      getHref,
      isItemNew,
      newDescription,
      getStatus,
      getTextValue,
      content,
      registerRow,
      store,
      draft,
    ],
  );
}
