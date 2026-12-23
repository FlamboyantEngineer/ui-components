'use client';

import { useCallback, useMemo } from 'react';
import { useStorage } from '../../core/provider.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useLatest } from '../../utils/use-latest.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { useShallowStable } from '../../utils/use-shallow-stable.js';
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
  const [source, setSource] = usePersistedValue<readonly DashboardGridItem[]>({
    value: props.layout,
    defaultValue: () => [...(props.defaultLayout ?? [])],
    persistKey: props.persistKey,
    codec: dashboardLayoutCodec,
  });
  const { items, defaultLayout } = props;
  const layout = useMemo(() => {
    const fallback = defaultLayout ?? [];
    return items
      ? placeDashboardTiles(source, items, { columns, fallback })
      : normalizeDashboardLayout(source, columns);
  }, [source, items, defaultLayout, columns]);
  const latest = useLatest(props);
  // Who the layout belongs to: a gesture started under one owner never writes to another. The key
  // and the storage adapter matter only to a layout the grid keeps itself.
  const isControlled = props.layout !== undefined;
  const storage = useStorage();
  const owner = useShallowStable({
    isControlled,
    persistKey: isControlled ? undefined : props.persistKey,
    storage: isControlled ? undefined : storage,
  });
  const commit = useCallback(
    (next: DashboardGridItem[]) => {
      setSource(next);
      latest.current.onLayoutChange?.(next);
    },
    [latest, setSource],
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
