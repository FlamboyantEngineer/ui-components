'use client';

// Collections of rows the reader selects, reorders or scrolls through at length: React Aria's grid
// list in its stack layout, each row drawn with the list row's text.

import {
  type ComponentProps,
  createContext,
  type ReactElement,
  type ReactNode,
  use,
  useMemo,
} from 'react';
import type { AriaLabellingProps, CollectionSelectionProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useStrings } from '../../core/provider.js';
import {
  Collection,
  GridList,
  GridListHeader,
  GridListItem,
  GridListLoadMoreItem,
  GridListSection,
  ListLayout,
  useDragAndDrop,
  Virtualizer,
} from '../../primitives/index.js';
import { shouldVirtualize } from '../../utils/automatic-virtualization.js';
import { toCollectionSelectionProps } from '../../utils/collection-selection.js';
import { createDropIndicator } from '../../utils/create-drop-indicator.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { keepControlFocusReturn } from '../../utils/keep-control-focus-return.js';
import { keyCollectionChildren } from '../../utils/key-collection-children.js';
import { memoizeCollection } from '../../utils/memoize-collection.js';
import { renderTextKeyRow } from '../../utils/text-control-keys.js';
import { toCollectionItemKey } from '../../utils/to-collection-key.js';
import { useCarriedFocus } from '../../utils/use-carried-focus.js';
import { useCarriedScroll } from '../../utils/use-carried-scroll.js';
import { useCollectionDragAndDrop } from '../../utils/use-collection-drag-and-drop.js';
import { useEmptyStateRender } from '../../utils/use-empty-state-render.js';
import { useHeldSelection } from '../../utils/use-held-selection.js';
import { useKeptCollectionAttributes } from '../../utils/use-kept-collection-attributes.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  type CollectionDropTarget,
  useReorderDragAndDrop,
} from '../../utils/use-reorder-drag-and-drop.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { armHandleDrag, DragHandle } from '../drag-handle/drag-handle.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { ListRowContent, type ListRowContentProps, type ListRowTone } from './list-row.js';

/** A reorder request: move `keys` before or after the row `targetKey`. */
export interface ListViewMove {
  /** The moved rows. */
  keys: Key[];
  /** The row the moved rows land beside. */
  targetKey: Key;
  /** Which side of the target they land on. */
  position: 'before' | 'after';
}

/** Opt-in row reordering by drag and drop. */
export interface ListViewReorderOptions {
  /** Reports one move. The list never reorders its rows itself: apply the move and re-render. */
  onMove: (move: ListViewMove) => void;
  /**
   * What starts a pointer drag: anywhere on the row (`row`, the default), or only its drag handle
   * (`handle`), which leaves presses elsewhere in the row, such as in a field, to the row.
   */
  dragTrigger?: 'row' | 'handle' | undefined;
}

/** Rows as children, or a function drawing a row or section from each of `items`. */
export type ListViewChildren<T> = ReactNode | ((item: T) => ReactElement);

export interface ListViewProps<T extends object>
  extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps, CollectionSelectionProps {
  /** The rows or sections as data, drawn by the function in `children`. */
  items?: Iterable<T> | undefined;
  /** `ListViewItem`s and `ListViewSection`s, or a function drawing one from each of `items`. */
  children?: ListViewChildren<T>;
  /** Values that, when they change, redraw the rows drawn from `items`. */
  dependencies?: readonly unknown[] | undefined;
  /** Called with the key of the row the reader activates. */
  onAction?: ((key: Key) => void) | undefined;
  /** Ask the stylesheet for dividers between rows. */
  divided?: boolean | undefined;
  /** Ask the stylesheet to keep each section's header in view while its rows scroll under it. */
  stickyHeaders?: boolean | undefined;
  /** Turns on row reordering by drag and drop, by pointer or from a row's drag handle. */
  reorder?: ListViewReorderOptions | undefined;
  /**
   * Renders only the rows in view. Unset, the list virtualizes by itself above 100 `items` without
   * `stickyHeaders`, measuring its rows; `false` draws every row.
   */
  virtualized?: boolean | undefined;
  /**
   * Row height in pixels for a virtualized list, which fixes every row. Defaults to 48, which a list
   * that virtualizes by itself takes as its rows' estimate.
   */
  rowHeight?: number | undefined;
  /** Asks for more rows when the end of the list scrolls into view. */
  onLoadMore?: (() => void) | undefined;
  /** More rows are loading: a loading row follows the rows. */
  isLoadingMore?: boolean | undefined;
  /** Draws the list while it has no rows. */
  emptyState?: ReactNode;
}

export interface ListViewItemProps
  extends
    RefProps<HTMLDivElement>,
    Omit<BaseProps, 'id'>,
    Pick<ListRowContentProps, 'title' | 'meta' | 'icon' | 'leading'> {
  /** The row's key in the list. */
  id?: Key | undefined;
  /** The text typeahead matches. Defaults to a string `title`. */
  textValue?: string | undefined;
  /** Makes the row a link: pressing it or Enter follows the address. */
  href?: string | undefined;
  /** Controls after the row text, such as an action button; arrow keys reach them. */
  trailing?: ReactNode;
  /** Semantic emphasis, such as an overdue or failed item. Defaults to `neutral`. */
  tone?: ListRowTone | undefined;
}

export interface ListViewSectionProps<T extends object>
  extends RefProps<HTMLDivElement>, Omit<BaseProps, 'id'> {
  /** The section's key in the list. */
  id?: Key | undefined;
  /** The section's header row, which also names the section. */
  title: string;
  /** The section's rows as data, drawn by the function in `children`. */
  items?: Iterable<T> | undefined;
  /** `ListViewItem`s, or a function drawing one from each of `items`. */
  children?: ListViewChildren<T>;
  /** Values that, when they change, redraw the rows drawn from `items`. */
  dependencies?: readonly unknown[] | undefined;
}

const viewHooks = createHooks('list-view', ['drop-indicator', 'loader']);
const itemHooks = createHooks('list-view-item', ['drag-handle', 'checkbox', 'trailing']);
const sectionHooks = createHooks('list-view-section', ['header']);

/** What starts a row's pointer drag while the list reorders; `null` while it does not. */
const ReorderingContext = createContext<'row' | 'handle' | null>(null);

/** A row element without React Aria's `draggable`, so only its handle starts a pointer drag. */
function renderHandleRow({ draggable: _draggable, ...props }: ComponentProps<'div'>) {
  return renderTextKeyRow(props);
}

const defaultRowHeight = 48;

const renderDropIndicator = createDropIndicator(viewHooks.slotClass('drop-indicator'));

function getKeyText(key: Key): string {
  return String(fromCollectionKey(key));
}

/** The move a drop makes, of the dragged rows not disabled now, or null. */
function resolveListMove(
  target: CollectionDropTarget,
  keys: ReadonlySet<Key>,
  disabled: ReadonlySet<Key>,
): ListViewMove | null {
  if (target.type !== 'item' || target.dropPosition === 'on' || keys.has(target.key)) return null;
  const moved = [...keys].flatMap((collectionKey) => {
    const key = fromCollectionKey(collectionKey);
    return disabled.has(key) ? [] : [key];
  });
  if (moved.length === 0) return null;
  return { keys: moved, targetKey: fromCollectionKey(target.key), position: target.dropPosition };
}

/** The building block's drag and drop hooks for the list's reorder options. */
function useListDragAndDrop(
  reorder: ListViewReorderOptions | undefined,
  disabled: ReadonlySet<Key>,
) {
  const options = useReorderDragAndDrop<ListViewMove>({
    resolveMove: (target, keys) => resolveListMove(target, keys, disabled),
    onMove: (move) => reorder?.onMove(move),
    getTextValue: getKeyText,
    renderDropIndicator,
  });
  const collection = useCollectionDragAndDrop(options, reorder !== undefined);
  const { dragAndDropHooks } = useDragAndDrop(collection.options);
  return { dragAndDropHooks, hasHooks: collection.hasHooks };
}

/** The rows: children, or the rows drawn from `items`, and the loading row when loading more. */
function ListViewRows<T extends object>(
  props: Pick<
    ListViewProps<T>,
    'items' | 'children' | 'dependencies' | 'onLoadMore' | 'isLoadingMore'
  >,
) {
  const strings = useStrings();
  const { items, children, dependencies, onLoadMore, isLoadingMore = false } = props;
  return (
    <>
      <Collection items={items} dependencies={dependencies}>
        {keyCollectionChildren(children)}
      </Collection>
      {onLoadMore ? (
        <GridListLoadMoreItem
          className={viewHooks.slotClass('loader')}
          isLoading={isLoadingMore}
          // React Aria calls it whenever the end is in view; a request already loading waits.
          onLoadMore={() => {
            if (!isLoadingMore) onLoadMore();
          }}
        >
          <EmptyState variant="loading" size="sm" description={strings.loading} />
        </GridListLoadMoreItem>
      ) : null}
    </>
  );
}

/** The list view itself, which `ListView` memoizes. */
function ListViewElement<T extends object>({
  items,
  children,
  dependencies,
  divided = false,
  stickyHeaders = false,
  reorder,
  virtualized: virtualizedProp,
  rowHeight,
  onLoadMore,
  isLoadingMore,
  emptyState,
  selectedKeys,
  defaultSelectedKeys,
  disabledKeys,
  onSelectionChange,
  onAction,
  className,
  ref,
  ...rest
}: ListViewProps<T>) {
  // Read once per new iterable, which may be one-shot, and shared by the selection and drops.
  const disabled = useMemo(() => new Set(disabledKeys ?? []), [disabledKeys]);
  const drag = useListDragAndDrop(reorder, disabled);
  const selection = useHeldSelection({ selectedKeys, defaultSelectedKeys, onSelectionChange });
  // Sticky headers stay in view only while every row is drawn, and rows given as elements are
  // not counted.
  const count = Array.isArray(items) && !stickyHeaders ? items.length : undefined;
  const virtualized = shouldVirtualize(count, virtualizedProp);
  const measuredRows = virtualized && virtualizedProp === undefined && rowHeight === undefined;
  // Turning virtualization on or off, or reordering on for the first time, mounts the list afresh;
  // the focused row and the scroll offset carry over.
  const mode = `${String(virtualized)} ${String(drag.hasHooks)}`;
  const carriedRef = useMergedRefs(
    useCarriedFocus<HTMLDivElement>(mode),
    useCarriedScroll<HTMLDivElement>(mode),
  );
  const keptRef = useKeptCollectionAttributes<HTMLDivElement>(rest);
  const listRef = useMergedRefs(carriedRef, keptRef, ref);
  const renderEmpty = useEmptyStateRender(emptyState);
  const list = (
    <GridList
      key={String(drag.hasHooks)}
      {...rest}
      {...toCollectionSelectionProps({ ...selection, disabledKeys: disabled })}
      ref={listRef}
      onAction={onAction && ((key) => onAction(fromCollectionKey(key)))}
      dragAndDropHooks={drag.dragAndDropHooks}
      // With handle drags only a press on a row's handle makes that row draggable.
      onPointerDownCapture={reorder?.dragTrigger === 'handle' ? armHandleDrag : undefined}
      renderEmptyState={renderEmpty}
      {...viewHooks.root({
        className,
        props: rest,
        data: {
          divided,
          stickyHeaders,
          reordering: reorder !== undefined,
          virtualized,
          measuredRows,
        },
      })}
    >
      <ListViewRows {...{ items, children, dependencies, onLoadMore, isLoadingMore }} />
    </GridList>
  );
  const height = rowHeight ?? defaultRowHeight;
  // A list that virtualizes by itself measures its rows, so they keep the heights the stylesheet
  // gives them.
  const layoutOptions = measuredRows
    ? { estimatedRowHeight: height, estimatedHeadingHeight: height, loaderHeight: height }
    : { rowHeight: height, headingHeight: height, loaderHeight: height };
  return (
    <ReorderingContext value={reorder ? (reorder.dragTrigger ?? 'row') : null}>
      {virtualized ? (
        <Virtualizer layout={ListLayout} layoutOptions={layoutOptions}>
          {list}
        </Virtualizer>
      ) : (
        list
      )}
    </ReorderingContext>
  );
}

/**
 * One row of a `ListView`: a drag handle while the list reorders, a selection checkbox while it
 * selects with toggles, the row text (`ListRowContent`) and trailing controls.
 */
export function ListViewItem({
  id,
  title,
  meta,
  icon,
  leading,
  trailing,
  tone = 'neutral',
  textValue,
  className,
  ...rest
}: ListViewItemProps) {
  const dragTrigger = use(ReorderingContext);
  const isReordering = dragTrigger !== null;
  return (
    <GridListItem
      {...rest}
      id={toCollectionItemKey(id)}
      textValue={textValue ?? (typeof title === 'string' ? title : undefined)}
      {...itemHooks.root({ className, props: rest, data: { tone } })}
      render={dragTrigger === 'handle' ? renderHandleRow : renderTextKeyRow}
    >
      {({ selectionMode, selectionBehavior, allowsDragging }) => (
        <>
          {allowsDragging && isReordering ? (
            <DragHandle className={itemHooks.slotClass('drag-handle')} />
          ) : null}
          {selectionMode !== 'none' && selectionBehavior === 'toggle' ? (
            <Checkbox size="sm" slot="selection" className={itemHooks.slotClass('checkbox')} />
          ) : null}
          <ListRowContent title={title} meta={meta} icon={icon} leading={leading} />
          {isEmptyNode(trailing) ? null : (
            <div ref={keepControlFocusReturn} {...itemHooks.slot('trailing')}>
              {trailing}
            </div>
          )}
        </>
      )}
    </GridListItem>
  );
}

/** A titled run of rows in a `ListView` (React Aria `GridListSection` with a header row). */
export function ListViewSection<T extends object>({
  id,
  title,
  items,
  dependencies,
  children,
  className,
  ...rest
}: ListViewSectionProps<T>) {
  return (
    <GridListSection
      {...rest}
      id={toCollectionItemKey(id)}
      {...sectionHooks.root({ className, props: rest })}
    >
      <GridListHeader className={sectionHooks.slotClass('header')}>{title}</GridListHeader>
      <Collection items={items} dependencies={dependencies}>
        {keyCollectionChildren(children)}
      </Collection>
    </GridListSection>
  );
}

/**
 * A list of rows on React Aria's grid list: single or multiple selection with checkboxes, actions,
 * links, typeahead, sections, reordering by drag and drop, virtualization, loading more and an
 * empty state. For a plain list of links and buttons, use `List`.
 *
 * Memoized: a parent render with the same props renders no row (UIC-LIST-ROW-3.7), so `items` and callbacks
 * should keep their identity between renders.
 */
export const ListView = memoizeCollection(ListViewElement);
