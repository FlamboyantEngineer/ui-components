'use client';

import { useContext, useLayoutEffect, useRef } from 'react';
import { TableStateContext } from '../../primitives/index.js';
import { createRecord } from '../../utils/create-record.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import type { TablePinOffsets } from './use-pinned-offsets.js';

function readSection(grid: HTMLElement, slot: 'header' | 'footer'): HTMLElement | null {
  return grid.querySelector<HTMLElement>(`:scope > .ui-table__${slot}`);
}

function listPinnedRows(grid: HTMLElement): HTMLElement[] {
  return [
    ...grid.querySelectorAll<HTMLElement>(':scope > .ui-table__body > .ui-table__row[data-pinned]'),
  ];
}

/**
 * Each pinned row's distance from its edge of the scroll area: the sticky header's or summary's
 * height, then the heights of the rows pinned between it and that edge.
 */
function measureRowOffsets(grid: HTMLElement, hasStickyEdges: boolean): TablePinOffsets {
  const offsets = createRecord<number>();
  const rows = listPinnedRows(grid);
  const stack = (pinned: readonly HTMLElement[], start: number) => {
    let offset = start;
    for (const row of pinned) {
      const key = row.getAttribute('data-key');
      if (key !== null) offsets[key] = offset;
      offset += row.offsetHeight;
    }
  };
  const edge = (slot: 'header' | 'footer') =>
    hasStickyEdges ? (readSection(grid, slot)?.offsetHeight ?? 0) : 0;
  stack(
    rows.filter((row) => row.dataset['pinned'] === 'top'),
    edge('header'),
  );
  stack(rows.filter((row) => row.dataset['pinned'] === 'bottom').reverse(), edge('footer'));
  return offsets;
}

/**
 * Measures where a static table's pinned rows stick, once for all of them, from inside its header:
 * after each change of the table's state, new rows included, and whenever the header, the summary
 * or a pinned row changes size.
 */
export function PinnedRowsProbe({
  hasStickyEdges,
  onMeasure,
}: {
  /** The header and the summary stay in view, so pinned rows stick beside them. */
  hasStickyEdges: boolean;
  /** Takes the offsets, by row collection key. */
  onMeasure: (offsets: TablePinOffsets) => void;
}) {
  // Read for its changes alone: each draws this again in the commit that draws the rows.
  useContext(TableStateContext);
  const ref = useRef<HTMLSpanElement>(null);
  const findGrid = () => ref.current?.closest<HTMLElement>('.ui-table__grid');
  const measure = () => {
    const grid = findGrid();
    if (grid) onMeasure(measureRowOffsets(grid, hasStickyEdges));
  };
  useLayoutEffect(measure);
  useResizeObserver(() => {
    const grid = findGrid();
    if (!grid) return [];
    return [readSection(grid, 'header'), readSection(grid, 'footer'), ...listPinnedRows(grid)];
  }, measure);
  return <span ref={ref} hidden />;
}
