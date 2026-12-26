'use client';

import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PlusGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, planningStrings } from '../../core/strings/index.js';
import {
  type DragAndDropOptions,
  GridList,
  GridListItem,
  ListLayout,
  Rect,
  useDragAndDrop,
  Virtualizer,
} from '../../primitives/index.js';
import { shouldVirtualize } from '../../utils/automatic-virtualization.js';
import { containedWidth } from '../../utils/contained-width.js';
import { createDropIndicator } from '../../utils/create-drop-indicator.js';
import { createKeyIndex } from '../../utils/create-key-index.js';
import { keepDrawnWhileHidden } from '../../utils/hidden-layout.js';
import { keepControlFocusReturn } from '../../utils/keep-control-focus-return.js';
import { keepItemsFindable, keepMeasuredSizes } from '../../utils/measured-layout.js';
import { requireDefined } from '../../utils/require-defined.js';
import { measureInScroller } from '../../utils/scroll-geometry.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useCollectionDragAndDrop } from '../../utils/use-collection-drag-and-drop.js';
import { useFocusKeptInView } from '../../utils/use-focus-kept-in-view.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import type { CollectionDropTarget } from '../../utils/use-reorder-drag-and-drop.js';
import { Button } from '../button/button.js';
import { armHandleDrag, DragHandle, yieldDragToControl } from '../drag-handle/drag-handle.js';
import type { BoardCardState } from './board.js';
import { BoardCardContent, createCardRow } from './board-card.js';
import { type BoardEmptyState, useBoardEmptyState } from './board-empty.js';
import { boardHooks as hooks } from './board-hooks.js';
import type { BoardCellAddress } from './board-moves.js';
import { BoardListFrame } from './board-scrollbars.js';
import type { BoardCardDrag } from './use-board-drag.js';

/** Scrolls the virtualized cell holding the card `key` toward it; other cells ignore the call. */
export type BoardCardReveal = (key: Key) => void;

/**
 * Takes a keydown the card `key` owns, its row's own or one from a widget in the card that left it
 * alone; returns whether the board claimed it.
 */
export type BoardCardKeyDown = (event: KeyboardEvent<HTMLElement>, key: Key) => boolean;

/** What every cell of a board draws its cards with. */
export interface BoardCellOptions<T> {
  /** Card moves by key, while the board takes card moves. */
  onCardKeyDown: BoardCardKeyDown | undefined;
  renderCard: (item: T, state: BoardCardState) => ReactNode;
  getTextValue: (item: T) => string;
  onAction: ((key: Key) => void) | undefined;
  onAddCard: ((cell: BoardCellAddress) => void) | undefined;
  /** The `aria-keyshortcuts` of a card while the board takes card moves. */
  keyShortcuts: string | undefined;
  /** Set for every cell; unset, each cell of more than 100 cards virtualizes by itself. */
  virtualized: boolean | undefined;
  /** What an empty cell says; unset, the provider's `noCards`. */
  emptyState: BoardEmptyState;
  drag: BoardCardDrag | null;
  /** Only a card's drag handle starts its pointer drag. */
  isHandleDrag: boolean;
  /** Where each virtualized cell registers its `BoardCardReveal` for focus after a move. */
  reveals: Set<BoardCardReveal>;
}

interface BoardCellProps<T> {
  /** The cell's column. */
  column: Key;
  /** The cell's lane; `null` on a board without lanes. */
  lane: Key | null;
  /** The cell's cards, in order. */
  items: readonly T[];
  isCollapsed: boolean;
  isOverLimit: boolean;
  /** The ids of the column title and, with lanes, the lane title, which name the cell. */
  labelledBy: string | undefined;
  options: BoardCellOptions<T>;
}

/** The estimated height of a card in a virtualized cell, in pixels; cards are measured. */
const estimatedCardHeight = 96;

type CardLayoutOptions = NonNullable<ConstructorParameters<typeof ListLayout>[0]> & {
  /** Lay out only the cards in view; otherwise every card renders. */
  isVirtualized: boolean;
};

/**
 * A cell's list layout, which renders only the cards in view while the board is virtualized and
 * every card otherwise. Every cell renders through the virtualizer either way, so that turning
 * virtualization on or off keeps the cards, their focus and their state mounted. It wraps one
 * layout instance, since library source extends no class (I1).
 */
function createCardLayout(): ListLayout<unknown, CardLayoutOptions> {
  const layout = keepItemsFindable(keepMeasuredSizes(new ListLayout<unknown, CardLayoutOptions>()));
  let isVirtualized = true;
  const update = layout.update.bind(layout);
  layout.update = (context) => {
    isVirtualized = context.layoutOptions?.isVirtualized ?? true;
    update(context);
  };
  const shouldInvalidate = layout.shouldInvalidateLayoutOptions.bind(layout);
  layout.shouldInvalidateLayoutOptions = (next, previous) =>
    next.isVirtualized !== previous.isVirtualized || shouldInvalidate(next, previous);
  const getVisible = layout.getVisibleLayoutInfos.bind(layout);
  layout.getVisibleLayoutInfos = (rect) =>
    getVisible(isVirtualized ? rect : new Rect(0, 0, Infinity, Infinity));
  return keepDrawnWhileHidden(layout);
}

const renderDropIndicator = createDropIndicator(hooks.slotClass('drop-indicator'));

/**
 * Scrolls a virtualized cell toward its card at `index`, which it does not render, so that the
 * virtualizer renders it: the card's place is estimated from the rendered card nearest to it (or the
 * cell's start), and each later call starts from a nearer, measured card.
 */
function scrollTowardCard(grid: HTMLElement, cards: { keys: readonly Key[]; index: number }) {
  const { keys, index } = cards;
  const indexes = new Map(keys.map((key, at) => [toKeyIdentity(key), at]));
  let anchor = { index: 0, top: 0 };
  for (const row of grid.querySelectorAll(`.${hooks.slotClass('card')}`)) {
    const at = indexes.get(row.getAttribute('data-key-identity') ?? '');
    if (at === undefined || Math.abs(at - index) >= Math.abs(anchor.index - index)) continue;
    anchor = { index: at, top: measureInScroller(row, grid).top };
  }
  const top = anchor.top + (index - anchor.index) * estimatedCardHeight;
  grid.scrollTop = Math.max(0, top - grid.clientHeight / 2);
}

/**
 * Registers a virtualized cell's `BoardCardReveal`, so that a card moved into the cell by keyboard
 * renders and takes focus wherever the cell is scrolled.
 */
function useCardReveal<T extends { id: Key }>(
  reveals: Set<BoardCardReveal> | null,
  items: readonly T[],
) {
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!reveals) return;
    const reveal: BoardCardReveal = (key) => {
      const keys = items.map((item) => item.id);
      const index = keys.indexOf(key);
      if (index >= 0 && grid.current) scrollTowardCard(grid.current, { keys, index });
    };
    reveals.add(reveal);
    return () => {
      reveals.delete(reveal);
    };
  }, [reveals, items]);
  return grid;
}

/**
 * A cell's grid list drag and drop hooks: its cards drag with the board's media type, and it takes
 * drops of the board's cards wherever `resolveDrop` lets them land. A board that has not taken
 * moves hands React Aria no hooks (`useCollectionDragAndDrop`).
 */
function useCellDragAndDrop(
  drag: BoardCardDrag | null,
  { column, lane }: BoardCellAddress,
  keys: ReadonlyMap<string, Key>,
) {
  const options = useMemo<DragAndDropOptions<object>>(() => {
    const address = { column, lane };
    const decodeTarget = (target: CollectionDropTarget): CollectionDropTarget | null => {
      if (target.type === 'root') return target;
      const key = keys.get(String(target.key));
      return key === undefined ? null : { ...target, key };
    };
    return {
      getItems: (dragged) =>
        drag
          ? [...dragged].map((key) => ({
              [drag.dragType]: String(key),
              'text/plain': drag.getTextValue(requireDefined(keys.get(String(key)))),
            }))
          : [],
      getAllowedDropOperations: () => ['move'],
      acceptedDragTypes: drag ? [drag.dragType] : [],
      onDragStart: ({ keys: dragged }) =>
        drag?.setDragging(keys.get(String([...dragged][0])) ?? null),
      onDragEnd: () => drag?.setDragging(null),
      getDropOperation: (target) => {
        const decoded = decodeTarget(target);
        return decoded && drag?.resolveDrop(address, decoded) ? 'move' : 'cancel';
      },
      onDrop: ({ target }) => {
        const decoded = decodeTarget(target);
        if (decoded) drag?.drop(address, decoded);
      },
      renderDropIndicator,
    };
  }, [drag, column, lane, keys]);
  const collection = useCollectionDragAndDrop(options, drag !== null);
  const { dragAndDropHooks } = useDragAndDrop(collection.options);
  return { dragAndDropHooks, hasHooks: collection.hasHooks };
}

/**
 * The cell's cards: a grid list of the caller's card content, virtualized on request. A collapsed
 * column's cell keeps its cards and draws no empty state.
 */
function BoardCards<T extends { id: Key }>({
  address,
  items,
  isCollapsed,
  labelledBy,
  options,
}: BoardCellProps<T> & { address: BoardCellAddress }) {
  const { renderCard, getTextValue, onAction, keyShortcuts, drag } = options;
  const virtualized = shouldVirtualize(items.length, options.virtualized);
  const keys = useMemo(() => createKeyIndex(items.map((item) => item.id)), [items]);
  const dragAndDrop = useCellDragAndDrop(drag, address, keys);
  const grid = useCardReveal(virtualized ? options.reveals : null, items);
  // Cards measured against their estimate move the focused card after the scroll that revealed it.
  useFocusKeptInView(grid, virtualized, String(dragAndDrop.hasHooks));
  const [layout] = useState(createCardLayout);
  const renderEmptyState = useBoardEmptyState(options.emptyState, address);
  // React Aria names the list itself; its overlay scrollbars read that id from the element.
  const [listElement, setListElement] = useState<HTMLDivElement | null>(null);
  const listRef = useMergedRefs(grid, setListElement);
  const list = (
    <GridList
      // The cell mounts afresh once, when the board first takes moves and brings drag hooks.
      key={String(dragAndDrop.hasHooks)}
      ref={listRef}
      // Every cell lays its cards out at its own width, virtualized or not.
      style={containedWidth}
      aria-labelledby={labelledBy}
      items={items}
      dependencies={[renderCard, getTextValue, keyShortcuts, options.onCardKeyDown, isCollapsed]}
      onAction={
        onAction &&
        ((key) => {
          const original = keys.get(String(key));
          if (original !== undefined) onAction(original);
        })
      }
      dragAndDropHooks={dragAndDrop.dragAndDropHooks}
      onPointerDownCapture={options.isHandleDrag ? armHandleDrag : yieldDragToControl}
      renderEmptyState={isCollapsed ? undefined : renderEmptyState}
      {...hooks.slot('cards', { virtualized, reordering: drag !== null })}
    >
      {(item) => (
        <GridListItem
          id={toCollectionKey(item.id)}
          textValue={getTextValue(item)}
          {...hooks.slot('card', { keyIdentity: toKeyIdentity(item.id), collapsed: isCollapsed })}
          render={createCardRow(item.id, options)}
        >
          {({ allowsDragging }) => (
            <>
              {allowsDragging && drag ? (
                <DragHandle className={hooks.slotClass('card-handle')} />
              ) : null}
              <div
                ref={keepControlFocusReturn}
                {...hooks.slot('card-content', { collapsed: isCollapsed })}
              >
                <BoardCardContent
                  item={item}
                  isColumnCollapsed={isCollapsed}
                  renderCard={renderCard}
                />
              </div>
            </>
          )}
        </GridListItem>
      )}
    </GridList>
  );
  return (
    <BoardListFrame isVirtualized={virtualized} listRef={grid} listId={listElement?.id}>
      <Virtualizer
        layout={layout}
        layoutOptions={{ estimatedRowSize: estimatedCardHeight, isVirtualized: virtualized }}
        shouldObserveItemSize
      >
        {list}
      </Virtualizer>
    </BoardListFrame>
  );
}

function BoardCellElement<T extends { id: Key }>(props: BoardCellProps<T>) {
  const strings = useText(commonStrings, planningStrings);
  const { column, lane, isCollapsed, isOverLimit, labelledBy, options } = props;
  const address = useMemo(() => ({ column, lane }), [column, lane]);
  const { onAddCard } = options;
  const data = { collapsed: isCollapsed, overLimit: isOverLimit };
  return (
    <div {...hooks.slot('cell', data)}>
      <BoardCards {...props} address={address} />
      {onAddCard && !isCollapsed ? (
        <Button
          variant="ghost"
          size="sm"
          startIcon={PlusGlyph}
          aria-describedby={labelledBy}
          className={hooks.slotClass('add')}
          onPress={() => onAddCard(address)}
        >
          {strings.addCard}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * One column of one lane: its cards, then the add-card button when the board takes new cards. A
 * collapsed column's cell keeps its cards mounted, drawn narrower, without the add-card button. A
 * cell whose cards and state stay the same is not drawn again (UIC-BOARD-1.11).
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic signature; the wrapped component keeps it
export const BoardCell = /* @__PURE__ */ memo(BoardCellElement) as typeof BoardCellElement;
