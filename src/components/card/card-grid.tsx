'use client';

// Card collections: React Aria's grid list in its grid layout, one item per card.

import { memo, type ReactElement, type ReactNode, useState } from 'react';
import type { AriaLabellingProps, CollectionSelectionProps } from '../../core/events.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, Key, LoadingState, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import {
  Collection,
  GridLayout,
  GridList,
  GridListItem,
  GridListLoadMoreItem,
  Size as LayoutSize,
  Virtualizer,
  WaterfallLayout,
} from '../../primitives/index.js';
import { containedListWidth } from '../../utils/contained-width.js';
import { keepDrawnWhileHidden } from '../../utils/hidden-layout.js';
import { keepControlFocusReturn } from '../../utils/keep-control-focus-return.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import { memoizeCollection } from '../../utils/memoize-collection.js';
import { readSizeProp } from '../../utils/number-props.js';
import { dropScriptUrl } from '../../utils/safe-url.js';
import { renderTextKeyRow } from '../../utils/text-control-keys.js';
import { useCarriedFocus } from '../../utils/use-carried-focus.js';
import { useEmptyStateRender } from '../../utils/use-empty-state-render.js';
import { useHeldSelection } from '../../utils/use-held-selection.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { isSameArray } from '../../utils/use-stable-array.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { CardSelectionContext, useCardSelectionSlot } from './card-selection.js';

/** `grid` lines cards up in rows and columns; `waterfall` stacks cards of different heights in columns. */
export type CardGridLayout = 'grid' | 'waterfall';

/** The smallest size, in pixels, the virtual layout gives a card. */
export interface CardGridItemSize {
  width: number;
  height: number;
}

export interface CardGridProps<T extends object>
  extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps, CollectionSelectionProps {
  /** The cards as data, drawn by the function in `children`. */
  items?: Iterable<T> | undefined;
  /** `CardGridItem`s, or a function drawing one from each of `items`. */
  children?: ReactNode | ((item: T) => ReactElement);
  /** Values that, when they change, redraw the items drawn from `items`. */
  dependencies?: readonly unknown[] | undefined;
  /** Called with the key of the card the reader opens. */
  onAction?: ((key: Key) => void) | undefined;
  /** How the cards are laid out. Defaults to `grid`; `waterfall` always renders only the cards in view. */
  layout?: CardGridLayout | undefined;
  /** Renders only the cards in view; the stylesheet must bound the grid's height. */
  virtualized?: boolean | undefined;
  /** The smallest card size in the virtual layout. Defaults to 200 by 200 pixels. */
  minItemSize?: CardGridItemSize | undefined;
  /** Asks for more cards when the end of the grid scrolls into view. */
  onLoadMore?: (() => void) | undefined;
  /**
   * What is loading: `loadingMore` adds a loading item after the cards, `loading` shows the loading
   * item in place of the empty state while the cards are fetched.
   */
  loadingState?: LoadingState | undefined;
  /** Draws the grid while it has no cards. */
  emptyState?: ReactNode;
}

/** The state a card grid item hands to a render function in its `children`. */
export interface CardGridItemState {
  /** Whether the item is selected, for the card's own `isSelected`. */
  isSelected: boolean;
}

export interface CardGridItemProps extends RefProps<HTMLDivElement>, Omit<BaseProps, 'id'> {
  /** The item's key in the grid. */
  id?: Key | undefined;
  /** The text typeahead matches and the item's accessible name. */
  textValue?: string | undefined;
  /** Makes the item a link: opening it follows the address. */
  href?: string | undefined;
  /** Called when the reader opens this item, as well as the grid's `onAction`. */
  onAction?: (() => void) | undefined;
  /** The item's content, usually a `Card`, or a function drawing it from the item's state. */
  children?: ReactNode | ((state: CardGridItemState) => ReactNode);
}

const gridHooks = createHooks('card-grid', ['loader']);
const itemHooks = createHooks('card-grid-item', ['checkbox']);

const defaultItemSize: CardGridItemSize = { width: 200, height: 200 };

/**
 * Bounds far beyond any screen for the waterfall's columns and card width. Without them a grid with
 * no measured size (React Aria gives it an infinite width in tests) asks for infinitely many columns
 * or cards of no finite height, and its layout throws or never settles.
 */
const waterfallColumnLimit = 1000;
const waterfallWidthLimit = 100_000;

interface CardVirtualizerProps {
  minItemSize: CardGridItemSize;
  children: ReactNode;
}

function readMinItemSize({ width, height }: CardGridItemSize): LayoutSize {
  return new LayoutSize(
    readSizeProp(width, defaultItemSize.width, 'CardGrid minItemSize.width'),
    readSizeProp(height, defaultItemSize.height, 'CardGrid minItemSize.height'),
  );
}

function GridVirtualizer({ minItemSize, children }: CardVirtualizerProps) {
  const [layout] = useState(() => keepDrawnWhileHidden(new GridLayout<object>()));
  return (
    <Virtualizer layout={layout} layoutOptions={{ minItemSize: readMinItemSize(minItemSize) }}>
      {children}
    </Virtualizer>
  );
}

function WaterfallVirtualizer({ minItemSize, children }: CardVirtualizerProps) {
  const [layout] = useState(() => keepDrawnWhileHidden(new WaterfallLayout<object>()));
  const layoutOptions = {
    minItemSize: readMinItemSize(minItemSize),
    maxItemSize: new LayoutSize(waterfallWidthLimit, Infinity),
    maxColumns: waterfallColumnLimit,
  };
  return (
    <Virtualizer layout={layout} layoutOptions={layoutOptions}>
      {children}
    </Virtualizer>
  );
}

/** Each caller key set's values when last read, and what React Aria was given for them. */
const keySnapshots = new WeakMap<
  Iterable<Key>,
  { values: readonly Key[]; snapshot: Iterable<Key> }
>();

/**
 * The caller's keys as React Aria can cache them by identity: a set changed in place gives a new
 * object. An unchanged set stays itself, since React Aria's own event sets carry the anchor of a
 * Shift+click range.
 */
function readGridKeys(keys: Iterable<Key> | 'all' | undefined) {
  if (keys === undefined || typeof keys === 'string') return keys;
  const values = Array.from(materializeIterator(keys));
  const held = keySnapshots.get(keys);
  if (held && isSameArray(held.values, values)) return held.snapshot;
  const snapshot = !held && keys instanceof Set ? keys : values;
  keySnapshots.set(keys, { values, snapshot });
  return snapshot;
}

/** The cards: children, or the cards drawn from `items`, and the loading item when loading more. */
function CardGridCards<T extends object>(
  props: Pick<
    CardGridProps<T>,
    'items' | 'children' | 'dependencies' | 'onLoadMore' | 'loadingState'
  >,
) {
  const strings = useText(commonStrings);
  const { items, children, dependencies, onLoadMore, loadingState } = props;
  const isLoading = loadingState !== undefined;
  return (
    <>
      <Collection items={items} dependencies={dependencies}>
        {children}
      </Collection>
      {onLoadMore || isLoading ? (
        <GridListLoadMoreItem
          className={gridHooks.slotClass('loader')}
          isLoading={isLoading}
          // React Aria calls it whenever the end is in view; a request already loading waits.
          onLoadMore={() => {
            if (!isLoading) onLoadMore?.();
          }}
        >
          <EmptyState variant="loading" size="sm" description={strings.loading} />
        </GridListLoadMoreItem>
      ) : null}
    </>
  );
}

/**
 * A collection of cards with two-dimensional arrow-key navigation, built on React Aria's grid list
 * in its grid layout: selection with checkboxes, actions, links, typeahead, a virtualized grid or
 * waterfall, loading more and an empty state. Memoized: a parent render with the same props, `items`
 * holding the same objects and a stable render function, draws no card.
 */
function CardGridElement<T extends object>({
  items,
  children,
  dependencies,
  layout = 'grid',
  virtualized = false,
  minItemSize = defaultItemSize,
  onLoadMore,
  loadingState,
  emptyState,
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
  disabledKeys,
  className,
  ref,
  ...rest
}: CardGridProps<T>) {
  // While any loading state is set, the loader stands in for the empty state (UIC-COLLECTIONS-1.2).
  const renderEmpty = useEmptyStateRender(loadingState === undefined ? emptyState : undefined);
  const selection = useHeldSelection({
    selectionMode: rest.selectionMode,
    selectedKeys,
    defaultSelectedKeys,
    onSelectionChange,
  });
  const isVirtual = virtualized || layout !== 'grid';
  const carriedRef = useCarriedFocus<HTMLDivElement>(isVirtual ? layout : 'plain');
  const gridRef = useMergedRefs(carriedRef, ref);
  const grid = (
    <GridList
      {...rest}
      onSelectionChange={selection.onSelectionChange}
      selectedKeys={readGridKeys(selection.selectedKeys)}
      disabledKeys={readGridKeys(disabledKeys)}
      ref={gridRef}
      layout="grid"
      renderEmptyState={renderEmpty}
      style={isVirtual ? containedListWidth : undefined}
      {...gridHooks.root({ className, props: rest, data: { virtualized: isVirtual } })}
    >
      <CardGridCards {...{ items, children, dependencies, onLoadMore, loadingState }} />
    </GridList>
  );
  if (!isVirtual) return grid;
  // React Aria's virtualizer cannot change its layout in place, so a new layout remounts it.
  const CardVirtualizer = layout === 'waterfall' ? WaterfallVirtualizer : GridVirtualizer;
  return <CardVirtualizer minItemSize={minItemSize}>{grid}</CardVirtualizer>;
}

export const CardGrid = memoizeCollection(CardGridElement);

interface CardGridItemContentProps {
  hasCheckbox: boolean;
  isSelected: boolean;
  children: CardGridItemProps['children'];
}

/**
 * The item's content, offering its selection checkbox to the card it holds. Memoized: React Aria
 * draws every item again when one item of the grid changes, and the unchanged ones end here.
 */
const CardGridItemContent = /* @__PURE__ */ memo(function CardGridItemContent({
  hasCheckbox,
  isSelected,
  children,
}: CardGridItemContentProps) {
  const checkbox = hasCheckbox ? (
    <Checkbox size="sm" slot="selection" className={itemHooks.slotClass('checkbox')} />
  ) : null;
  const { slot, isClaimed } = useCardSelectionSlot(checkbox);
  return (
    <>
      {isClaimed ? null : checkbox}
      <CardSelectionContext value={slot}>
        {typeof children === 'function' ? children({ isSelected }) : children}
      </CardSelectionContext>
    </>
  );
});

/**
 * One item of a `CardGrid`, usually holding a `Card`. While the grid selects with toggles, it has a
 * selection checkbox: the card it holds draws it at the start of its header row, and content that
 * is no card has it before it. A render function receives the item's `isSelected` for the card.
 */
export function CardGridItem({ ref, className, href, children, ...rest }: CardGridItemProps) {
  const itemRef = useMergedRefs(keepControlFocusReturn, ref);
  return (
    <GridListItem
      {...rest}
      {...itemHooks.root({ className, props: rest })}
      href={dropScriptUrl(href)}
      ref={itemRef}
      render={renderTextKeyRow}
    >
      {({ selectionMode, selectionBehavior, isSelected }) => (
        <CardGridItemContent
          hasCheckbox={selectionMode !== 'none' && selectionBehavior === 'toggle'}
          isSelected={isSelected}
        >
          {children}
        </CardGridItemContent>
      )}
    </GridListItem>
  );
}
