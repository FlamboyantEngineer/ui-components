'use client';

import { useCallback, useMemo } from 'react';
import { usePersistentState } from '../../core/provider.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useLatest } from '../../utils/use-latest.js';
import type { DashboardGridProps } from './dashboard-grid.js';
import {
  type DashboardGridItem,
  dashboardLayoutCodec,
  fitColumns,
  normalizeDashboardLayout,
  placeDashboardTiles,
  reflowDashboardLayout,
} from './dashboard-layout.js';
import { readGap } from './use-tile-moves.js';

/** The layout shown: the committed one, or the preview while a tile moves. */
export function useDashboardLayout(
  props: Pick<
    DashboardGridProps,
    'items' | 'layout' | 'defaultLayout' | 'onLayoutChange' | 'persistKey'
  >,
  columns: number,
) {
  const [own, setOwn] = usePersistentState<DashboardGridItem[]>(
    props.layout === undefined ? props.persistKey : undefined,
    () => [...(props.defaultLayout ?? [])],
    { codec: dashboardLayoutCodec },
  );
  const source = props.layout ?? own;
  const { items, defaultLayout } = props;
  const layout = useMemo(() => {
    const fallback = defaultLayout ?? [];
    const placed = items ? placeDashboardTiles(source, items, { columns, fallback }) : source;
    return normalizeDashboardLayout(placed, columns);
  }, [source, items, defaultLayout, columns]);
  const latest = useLatest(props);
  // Who the layout belongs to: a gesture started under one owner never writes to another.
  const owner = props.layout === undefined ? `own:${props.persistKey ?? ''}` : 'controlled';
  const commit = useCallback(
    (next: DashboardGridItem[]) => {
      if (latest.current.layout === undefined) setOwn(next);
      latest.current.onLayoutChange?.(next);
    },
    [latest, setOwn],
  );
  return { layout, commit, owner };
}

/**
 * How many columns fit: the layout's own, or fewer below `minColumnWidth` per column once the gaps
 * between them are counted.
 */
export function useShownColumns(element: Element | null, columns: number, minColumnWidth?: number) {
  // The content box: the grid's padding and border hold no column.
  const width = useElementSize(element, { enabled: minColumnWidth !== undefined })?.width ?? 0;
  if (minColumnWidth === undefined || !(minColumnWidth > 0) || width <= 0 || !element) {
    return columns;
  }
  return Math.min(columns, fitColumns(width, minColumnWidth, readGap(element, 'columnGap')));
}

/**
 * The layout shown (reflowed onto fewer columns, else the preview, else the committed layout) and
 * the tiles' reading order: that of the settled layout shown, so the document and keyboard order
 * follow a reflow, while a pointer preview never reorders the tiles mid-drag.
 */
export function useShownLayout(
  committed: DashboardGridItem[],
  preview: DashboardGridItem[] | undefined,
  { columns, shownColumns }: { columns: number; shownColumns: number },
) {
  const reflowed = useMemo(
    () =>
      shownColumns < columns
        ? reflowDashboardLayout(committed, { from: columns, to: shownColumns })
        : null,
    [committed, columns, shownColumns],
  );
  const order = useMemo(
    () => [...(reflowed ?? committed)].sort((a, b) => a.y - b.y || a.x - b.x),
    [reflowed, committed],
  );
  return { shown: reflowed ?? preview ?? committed, order };
}
