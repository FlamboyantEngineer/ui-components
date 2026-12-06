'use client';

import { useId, useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import type { BoardColumn, BoardLane, BoardProps } from './board.js';
import {
  type BoardCellItems,
  type BoardLayout,
  createBoardLayout,
  createCellItems,
} from './board-moves.js';
import { type CollapsedKeys, useCollapsedKeys } from './use-board-collapse.js';

/** What the board's parts read: its cells, counts, collapsed state and title ids. */
export interface BoardModel<T> {
  columns: readonly BoardColumn[];
  columnKeys: readonly Key[];
  layout: BoardLayout;
  itemsByKey: ReadonlyMap<Key, T>;
  collapsedColumns: CollapsedKeys;
  collapsedLanes: CollapsedKeys;
  /** The id of a column's title, by the column's index. */
  columnTitleId: (index: number) => string;
  /** The id of a lane's title, by the lane's index. */
  laneTitleId: (index: number) => string;
  /** The cards of a column across lanes. */
  countColumn: (column: Key) => number;
  /** The cards of a lane across columns. */
  countLane: (lane: Key) => number;
  /** Whether a column holds more cards than its limit. */
  isOverLimit: (column: BoardColumn) => boolean;
  /** The items of one cell, in order. */
  getCellItems: (column: Key, lane: Key | null) => readonly T[];
}

type BoardModelProps<T extends { id: Key }> = Pick<
  BoardProps<T>,
  | 'columns'
  | 'lanes'
  | 'items'
  | 'getColumn'
  | 'getLane'
  | 'collapsedColumns'
  | 'defaultCollapsedColumns'
  | 'onCollapsedColumnsChange'
  | 'collapsedLanes'
  | 'defaultCollapsedLanes'
  | 'onCollapsedLanesChange'
  | 'persistKey'
>;

function useLaneKeys(lanes: readonly BoardLane[] | undefined): readonly (Key | null)[] {
  return useMemo(() => (lanes ? lanes.map((lane) => lane.id) : [null]), [lanes]);
}

const noItems: readonly never[] = [];

/** Every cell's items, keeping the list of each cell a change leaves alone. */
function useCellItems<T>(layout: BoardLayout, itemsByKey: ReadonlyMap<Key, T>): BoardCellItems<T> {
  const [kept, setKept] = useState(() => ({
    layout,
    itemsByKey,
    cells: createCellItems(layout, itemsByKey, null),
  }));
  if (kept.layout === layout && kept.itemsByKey === itemsByKey) return kept.cells;
  const next = { layout, itemsByKey, cells: createCellItems(layout, itemsByKey, kept.cells) };
  setKept(next);
  return next.cells;
}

/** The board's cells, counts and collapsed columns and lanes, from its props. */
export function useBoardModel<T extends { id: Key }>(props: BoardModelProps<T>): BoardModel<T> {
  const { columns, lanes, items, getColumn, getLane, persistKey } = props;
  const baseId = useId();
  const collapsedColumns = useCollapsedKeys({
    value: props.collapsedColumns,
    defaultValue: props.defaultCollapsedColumns,
    onChange: props.onCollapsedColumnsChange,
    storageKey: persistKey && `${persistKey}:columns`,
  });
  const collapsedLanes = useCollapsedKeys({
    value: props.collapsedLanes,
    defaultValue: props.defaultCollapsedLanes,
    onChange: props.onCollapsedLanesChange,
    storageKey: persistKey && `${persistKey}:lanes`,
  });
  const columnKeys = useMemo(() => columns.map((column) => column.id), [columns]);
  const laneKeys = useLaneKeys(lanes);
  const layout = useMemo(
    () =>
      createBoardLayout({
        columns: columnKeys,
        lanes: laneKeys,
        items,
        getKey: (item) => item.id,
        getColumn,
        getLane: lanes ? getLane : undefined,
      }),
    [columnKeys, laneKeys, lanes, items, getColumn, getLane],
  );
  const itemsByKey = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const cellItems = useCellItems(layout, itemsByKey);
  const countColumn = (column: Key) => layout.columnCounts.get(column) ?? 0;
  return {
    columns,
    columnKeys,
    layout,
    itemsByKey,
    collapsedColumns,
    collapsedLanes,
    columnTitleId: (index) => `${baseId}-column-${index}`,
    laneTitleId: (index) => `${baseId}-lane-${index}`,
    countColumn,
    countLane: (lane) => layout.laneCounts.get(lane) ?? 0,
    isOverLimit: (column) => column.limit !== undefined && countColumn(column.id) > column.limit,
    getCellItems: (column, lane) => cellItems.get(column)?.get(lane) ?? noItems,
  };
}
