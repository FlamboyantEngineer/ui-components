'use client';

import type { DOMAttributes, PointerEvent } from 'react';
import { useLocale } from '../../primitives/index.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import type { DashboardGridItem } from './dashboard-layout.js';

/** `move` shifts a tile; `resize` changes its span from its bottom end corner. */
export type TileMoveKind = 'move' | 'resize';

/** The pixels one column and one row step across, gaps included. */
export interface CellStep {
  column: number;
  row: number;
}

interface TileMoveOptions {
  item: DashboardGridItem;
  kind: TileMoveKind;
  /** The grid's columns, which a resize never reaches past. */
  columns: number;
  /** The narrowest and shortest a resize may make the tile. */
  minColumnSpan: number;
  minRowSpan: number;
  /** Reads the cell step when a pointer presses the handle. */
  measureStep: () => CellStep;
  /** Reads where the grid starts on the page, which scrolling any box around it moves. */
  measureStart: () => Point;
  /** Starts a gesture session and returns it; a session the grid ends never previews again. */
  onStart: () => number;
  /** Shows where the tile would go, from the tile as it was when the gesture started. */
  onPreview: (next: DashboardGridItem, origin: DashboardGridItem, session: number) => void;
  /** Keeps the session's last preview; `isKeyboard` for a move made with the arrow keys. */
  onCommit: (session: number, isKeyboard: boolean) => void;
  /** The grid shows this handle's drag, so Escape is the drag's. */
  isDragging: boolean;
  /** Ends the session without keeping it. */
  onAbandon: (session: number) => void;
}

interface Cells {
  x: number;
  y: number;
}

/** A place on the page, in pixels. */
interface Point {
  x: number;
  y: number;
}

interface TileDrag {
  /** The gesture's session, `null` until the pointer first reaches another cell. */
  session: number | null;
  origin: DashboardGridItem;
  step: CellStep;
  /** Where the press began, from the grid's start. */
  press: Point;
  /** How far the last preview moved the tile. */
  cells: Cells;
}

/**
 * A span after a resize by `delta` cells. Growing reaches at least `minimum`; a span stored below
 * it stays as it is until it grows, so a step never grows a side it shrinks or leaves alone.
 */
function resizeSpan(span: number, delta: number, minimum: number): number {
  const least = delta > 0 ? minimum : Math.min(minimum, span);
  return Math.max(least, span + delta);
}

/**
 * The tile an accumulated move of `cells` makes from `origin`. A resize keeps the tile's start, so
 * it never spans past the last column.
 */
function resolveMovedItem(
  { origin, cells }: { origin: DashboardGridItem; cells: Cells },
  {
    kind,
    columns,
    minColumnSpan,
    minRowSpan,
  }: Pick<TileMoveOptions, 'kind' | 'columns' | 'minColumnSpan' | 'minRowSpan'>,
): DashboardGridItem {
  if (kind === 'move') return { ...origin, x: origin.x + cells.x, y: origin.y + cells.y };
  return {
    ...origin,
    w: Math.min(columns - origin.x, resizeSpan(origin.w, cells.x, minColumnSpan)),
    h: resizeSpan(origin.h, cells.y, minRowSpan),
  };
}

/** The cells each arrow key moves by, before the reading direction turns them. */
const arrowCells: ReadonlyMap<string, Cells> = new Map([
  ['ArrowLeft', { x: -1, y: 0 }],
  ['ArrowRight', { x: 1, y: 0 }],
  ['ArrowUp', { x: 0, y: -1 }],
  ['ArrowDown', { x: 0, y: 1 }],
]);

/**
 * Pointer drags and arrow keys that move or resize a tile by whole cells. A pointer move snaps to
 * the nearest cell, and previews again only when it reaches another cell; each arrow key press
 * moves one cell, toward the inline end for the right arrow in left-to-right text and the left
 * arrow in right-to-left text. Escape, a cancelled pointer or an unmounted handle abandons a drag.
 */
export function useTileMove(options: TileMoveOptions): DOMAttributes<HTMLButtonElement> {
  const sign = useLocale().direction === 'rtl' ? -1 : 1;
  const abandon = ({ session }: TileDrag) => {
    if (session !== null) options.onAbandon(session);
  };
  // Measured from the grid, so whatever scrolls the grid under the pointer counts as travel.
  const toGrid = ({ pageX, pageY }: PointerEvent): Point => {
    const start = options.measureStart();
    return { x: pageX - start.x, y: pageY - start.y };
  };
  const pointer = usePointerDrag<HTMLButtonElement, TileDrag>({
    cancelsOnUnmount: true,
    cancelsOnEscape: () => options.isDragging,
    onStart: (press) => {
      press.preventDefault();
      press.stopPropagation();
      return {
        session: null,
        origin: options.item,
        step: options.measureStep(),
        press: toGrid(press),
        cells: { x: 0, y: 0 },
      };
    },
    onMove: (move, drag) => {
      const at = toGrid(move);
      const cells = {
        x: Math.round((sign * (at.x - drag.press.x)) / drag.step.column),
        y: Math.round((at.y - drag.press.y) / drag.step.row),
      };
      if (drag.cells.x === cells.x && drag.cells.y === cells.y) return;
      drag.cells = cells;
      drag.session ??= options.onStart();
      options.onPreview(resolveMovedItem(drag, options), drag.origin, drag.session);
    },
    onEnd: (_release, drag, isCancelled) => {
      if (isCancelled) abandon(drag);
      else if (drag.session !== null) options.onCommit(drag.session, false);
    },
    onCancel: abandon,
  });
  return {
    ...pointer,
    onKeyDown: (event) => {
      const arrow = arrowCells.get(event.key);
      // Only plain arrows move or resize; modified, composing and already handled keys pass by.
      if (!arrow || !isFreeEditKey(event.nativeEvent) || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      const session = options.onStart();
      const cells = { x: sign * arrow.x, y: arrow.y };
      const origin = options.item;
      options.onPreview(resolveMovedItem({ origin, cells }, options), origin, session);
      options.onCommit(session, true);
    },
  };
}
