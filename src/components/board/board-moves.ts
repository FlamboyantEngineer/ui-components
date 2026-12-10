// Pure move computations for a board: where a dropped or keyboard-moved card lands, and where a
// dragged column goes. Boards report moves; owners apply and persist them.

import type { Key } from '../../core/props.js';
import { shouldVirtualize } from '../../utils/automatic-virtualization.js';
import type { CollectionDropTarget } from '../../utils/use-reorder-drag-and-drop.js';

/** Which side of its target a moved card or column lands on. */
export type BoardMovePosition = 'before' | 'after';

/** A card move: the card `key` lands in the cell of `column` and `lane`, beside `targetKey`. */
export interface BoardMove {
  /** The moved card. */
  key: Key;
  /** The column it lands in. */
  column: Key;
  /** The lane it lands in; `null` on a board without lanes. */
  lane: Key | null;
  /** The card it lands beside, or `null` when the cell holds no other card. */
  targetKey: Key | null;
  /** Which side of the target it lands on; `after` when there is no target. */
  position: BoardMovePosition;
}

/** A column move: the column `key` takes the slot before or after the column `targetKey`. */
export interface BoardColumnMove {
  /** The moved column. */
  key: Key;
  /** The column it lands beside. */
  targetKey: Key;
  /** Which side of the target it lands on. */
  position: BoardMovePosition;
}

/** A cell of the board: one column in one lane (`null` without lanes). */
export interface BoardCellAddress {
  column: Key;
  lane: Key | null;
}

/** The direction of a keyboard card move, in reading order. */
export type BoardMoveDirection = 'up' | 'down' | 'previous' | 'next';

/** The cards of every cell in order, and the columns in order. */
export interface BoardLayout {
  /** The cards of each cell, by column, then by lane. */
  cells: ReadonlyMap<Key, ReadonlyMap<Key | null, readonly Key[]>>;
  /** Card counts across cells, shared by every header and limit indicator. */
  columnCounts: ReadonlyMap<Key, number>;
  laneCounts: ReadonlyMap<Key | null, number>;
  /** Each card's cell. */
  addresses: ReadonlyMap<Key, BoardCellAddress>;
  /** The columns, in order: a keyboard move reaches every one, collapsed or open. */
  columns: readonly Key[];
}

interface BoardLayoutOptions<T> {
  columns: readonly Key[];
  /** The lanes in order, or `[null]` for a board without lanes. */
  lanes: readonly (Key | null)[];
  items: readonly T[];
  getKey: (item: T) => Key;
  getColumn: (item: T) => Key;
  getLane: ((item: T) => Key) | undefined;
}

/** The cards of one cell, in order. */
export function getCellCards(
  layout: BoardLayout,
  { column, lane }: BoardCellAddress,
): readonly Key[] {
  return layout.cells.get(column)?.get(lane) ?? [];
}

/** The items of every cell, by column, then by lane. */
export type BoardCellItems<T> = ReadonlyMap<Key, ReadonlyMap<Key | null, readonly T[]>>;

/**
 * The items of every cell, in order. A cell that holds the same items as in `previous` keeps that
 * list, so a move hands new lists only to the cells it changes.
 */
export function createCellItems<T>(
  layout: BoardLayout,
  itemsByKey: ReadonlyMap<Key, T>,
  previous: BoardCellItems<T> | null,
): BoardCellItems<T> {
  const cells = new Map<Key, Map<Key | null, readonly T[]>>();
  for (const [column, lanes] of layout.cells) {
    const columnCells = new Map<Key | null, readonly T[]>();
    for (const [lane, keys] of lanes) {
      const items = keys.flatMap((key) => itemsByKey.get(key) ?? []);
      const kept = previous?.get(column)?.get(lane);
      columnCells.set(lane, kept && isSameList(kept, items) ? kept : items);
    }
    cells.set(column, columnCells);
  }
  return cells;
}

/** Whether any cell virtualizes: `virtualized` when set, otherwise a cell over the automatic count. */
export function isAnyCellVirtualized(
  layout: BoardLayout,
  virtualized: boolean | undefined,
): boolean {
  if (virtualized !== undefined) return virtualized;
  return [...layout.cells.values()].some((lanes) =>
    [...lanes.values()].some((keys) => shouldVirtualize(keys.length, undefined)),
  );
}

/** Whether two lists hold the same items, by identity, in the same order. */
function isSameList<T>(left: readonly T[], right: readonly T[]): boolean {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

/**
 * Sorts the items into the board's cells, keeping their order. Items whose column (or lane, on a
 * board with lanes) is not on the board are left out.
 */
export function createBoardLayout<T>(options: BoardLayoutOptions<T>): BoardLayout {
  const { columns, lanes, items, getKey, getColumn, getLane } = options;
  const cells = new Map<Key, Map<Key | null, Key[]>>(
    columns.map((column) => [column, new Map(lanes.map((lane) => [lane, []]))]),
  );
  const addresses = new Map<Key, BoardCellAddress>();
  for (const item of items) {
    const address = { column: getColumn(item), lane: getLane ? getLane(item) : null };
    const cell = cells.get(address.column)?.get(address.lane);
    if (!cell) continue;
    const key = getKey(item);
    cell.push(key);
    addresses.set(key, address);
  }
  const columnCounts = new Map<Key, number>();
  const laneCounts = new Map<Key | null, number>();
  for (const [column, columnCells] of cells) {
    let total = 0;
    for (const [lane, cards] of columnCells) {
      total += cards.length;
      laneCounts.set(lane, (laneCounts.get(lane) ?? 0) + cards.length);
    }
    columnCounts.set(column, total);
  }
  return { cells, addresses, columns, columnCounts, laneCounts };
}

/** The move that lands `key` at `index` among the other cards of `address`. */
function moveToIndex(
  layout: BoardLayout,
  { key, address, index }: { key: Key; address: BoardCellAddress; index: number },
): BoardMove {
  const others = getCellCards(layout, address).filter((card) => card !== key);
  const before = others[index];
  if (before !== undefined) return { key, ...address, targetKey: before, position: 'before' };
  return { key, ...address, targetKey: others.at(-1) ?? null, position: 'after' };
}

// React Aria can check every candidate in a cell during one keyboard drag. Index the cell once
// per layout array, and only when needed. Use each key's first position, like Array#indexOf.
const cellPositions = new WeakMap<readonly Key[], ReadonlyMap<Key, number>>();

function getCellPositions(cards: readonly Key[]): ReadonlyMap<Key, number> {
  const previous = cellPositions.get(cards);
  if (previous) return previous;
  const positions = new Map<Key, number>();
  cards.forEach((key, index) => {
    if (!positions.has(key)) positions.set(key, index);
  });
  cellPositions.set(cards, positions);
  return positions;
}

/** The position under strict equality, which Array#indexOf does not find for NaN. */
function cardIndex(positions: ReadonlyMap<Key, number>, key: Key): number {
  return Number.isNaN(key) ? -1 : (positions.get(key) ?? -1);
}

/** Whether `move` leaves the card where it already is. */
function isSamePlace(layout: BoardLayout, move: BoardMove): boolean {
  const current = layout.addresses.get(move.key);
  if (!current || current.column !== move.column || current.lane !== move.lane) return false;
  if (move.targetKey === null) return true;
  const positions = getCellPositions(getCellCards(layout, current));
  const offset = cardIndex(positions, move.targetKey) - cardIndex(positions, move.key);
  return offset === (move.position === 'before' ? 1 : -1);
}

/**
 * The move a drop of the card `key` on `target` in the cell `address` makes, or `null` where it may
 * not land or would stay where it is. A drop on a card, rather than beside it, is refused; a drop on
 * the cell itself lands after its last card.
 */
export function resolveBoardDrop(
  layout: BoardLayout,
  { key, address, target }: { key: Key; address: BoardCellAddress; target: CollectionDropTarget },
): BoardMove | null {
  if (!layout.addresses.has(key)) return null;
  let move: BoardMove;
  if (target.type === 'root') {
    const targetKey = getCellCards(layout, address).findLast((card) => card !== key) ?? null;
    move = { key, ...address, targetKey, position: 'after' };
  } else {
    if (target.dropPosition === 'on' || target.key === key) return null;
    const cards = getCellCards(layout, address);
    if (cards.length === 0 || !getCellPositions(cards).has(target.key)) return null;
    move = { key, ...address, targetKey: target.key, position: target.dropPosition };
  }
  return isSamePlace(layout, move) ? null : move;
}

/**
 * The move a keyboard chord makes: `up` and `down` pass the neighbouring card of the cell, and
 * `previous` and `next` take the card to the same place in the neighbouring open column of its lane.
 * Returns `undefined` when `key` is not a card of the board, and `null` at either end.
 */
export function resolveBoardKeyboardMove(
  layout: BoardLayout,
  { key, direction }: { key: Key; direction: BoardMoveDirection },
): BoardMove | null | undefined {
  const address = layout.addresses.get(key);
  if (!address) return undefined;
  const cards = getCellCards(layout, address);
  const index = cards.indexOf(key);
  if (direction === 'up' || direction === 'down') {
    const targetKey = cards[index + (direction === 'up' ? -1 : 1)];
    if (targetKey === undefined) return null;
    return { key, ...address, targetKey, position: direction === 'up' ? 'before' : 'after' };
  }
  const columnIndex = layout.columns.indexOf(address.column);
  const column =
    columnIndex < 0 ? undefined : layout.columns[columnIndex + (direction === 'previous' ? -1 : 1)];
  if (column === undefined) return null;
  return moveToIndex(layout, { key, address: { column, lane: address.lane }, index });
}

/**
 * The move a drop of the column `key` on the column `targetKey` makes: the dragged column takes the
 * target's slot, landing after it when it comes from the left and before it otherwise. `null` when
 * either is missing or they are the same column.
 */
export function resolveColumnDrop(
  columns: readonly Key[],
  { key, targetKey }: { key: Key; targetKey: Key },
): BoardColumnMove | null {
  const from = columns.indexOf(key);
  const to = columns.indexOf(targetKey);
  if (from < 0 || to < 0 || from === to) return null;
  return { key, targetKey, position: from < to ? 'after' : 'before' };
}

/** The move of the column `key` one place toward the start (-1) or the end (1), or `null` there. */
export function stepColumnMove(
  columns: readonly Key[],
  key: Key,
  step: -1 | 1,
): BoardColumnMove | null {
  const index = columns.indexOf(key);
  const targetKey = index < 0 ? undefined : columns[index + step];
  if (targetKey === undefined) return null;
  return { key, targetKey, position: step < 0 ? 'before' : 'after' };
}

/** `items` with the item `key` moved to the slot before or after `targetKey`, or to the end. */
function placeItem<T extends { id: Key }>(
  items: readonly T[],
  { key, targetKey, position }: { key: Key; targetKey: Key | null; position: BoardMovePosition },
  place: (item: T) => T,
): T[] {
  const moved = items.find((item) => item.id === key);
  if (!moved) return [...items];
  const rest = items.filter((item) => item.id !== key);
  const at = targetKey === null ? -1 : rest.findIndex((item) => item.id === targetKey);
  const index = at < 0 ? rest.length : at + (position === 'after' ? 1 : 0);
  return [...rest.slice(0, index), place(moved), ...rest.slice(index)];
}

/**
 * The items after a card move, leaving the input unchanged: the moved item takes its new cell
 * through `place` (which returns the item with its column and lane set) and lands beside its target,
 * or at the end without one.
 */
export function applyBoardMove<T extends { id: Key }>(
  items: readonly T[],
  move: BoardMove,
  place: (item: T, cell: BoardCellAddress) => T,
): T[] {
  return placeItem(items, move, (item) => place(item, { column: move.column, lane: move.lane }));
}

/** The columns after a column move, leaving the input unchanged. */
export function applyColumnMove<T extends { id: Key }>(
  columns: readonly T[],
  move: BoardColumnMove,
): T[] {
  return placeItem(columns, move, (column) => column);
}
