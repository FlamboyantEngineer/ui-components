'use client';

import { useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import type { TimeScaleWeekday } from '../../utils/time-scale.js';
import type { TimelineProps } from './timeline.js';
import {
  createTimelineAxis,
  type ItemDays,
  resolveScaleCells,
  resolveTimelineRange,
  type TimelineAxis,
  type TimelineDependency,
  type TimelineItem,
  type TimelineRange,
  type TimelineScale,
  type TimelineScaleCells,
  timelineScales,
} from './timeline-geometry.js';
import {
  applyTimelineDraft,
  createTimelineLayoutCache,
  readTimelineEntries,
  resolveTimelineLayout,
  type TimelineLayout,
} from './timeline-layout.js';
import { flattenTimelineRows, type VisibleRow } from './timeline-rows.js';

export interface TimelineChartModel {
  axis: TimelineAxis;
  cells: TimelineScaleCells;
  rows: readonly VisibleRow[];
  itemsByRow: ReadonlyMap<Key, readonly TimelineItem[]> | null;
  layout: TimelineLayout;
  /** The host's range when it gives a readable one: keys and drags keep each item in it. */
  bounds: TimelineRange | undefined;
}

interface TimelineChartOptions extends Pick<TimelineProps, 'rows' | 'items' | 'range' | 'view'> {
  expanded: ReadonlySet<Key>;
  draft: ItemDays | null;
  dependencies: readonly TimelineDependency[];
  scale: TimelineScale;
  today: string | null;
  locale: string;
  /** The day weeks start on, instead of the locale's first day of the week. */
  firstDayOfWeek: TimeScaleWeekday | undefined;
  rowHeight: number;
  hasRowColumns: boolean;
}

/** Each row's own items, in item order. */
function groupByRow(items: readonly TimelineItem[]) {
  const byRow = new Map<Key, TimelineItem[]>();
  for (const item of items) {
    const group = byRow.get(item.rowId);
    if (group) group.push(item);
    else byRow.set(item.rowId, [item]);
  }
  return byRow;
}

/** The chart's stable scale and visible rows, derived only when the chart is shown. */
export function useTimelineChart({
  rows: sourceRows,
  items,
  range,
  view,
  expanded,
  draft,
  dependencies,
  scale,
  today,
  locale,
  firstDayOfWeek,
  rowHeight,
  hasRowColumns,
}: TimelineChartOptions): TimelineChartModel | null {
  const isChart = view === 'chart';
  const week = useMemo(() => ({ locale, firstDayOfWeek }), [locale, firstDayOfWeek]);
  const resolved = useMemo(
    () => (isChart ? resolveTimelineRange({ range, items, scale, today, week }) : null),
    [isChart, range, items, scale, today, week],
  );
  // A replacement range object or an item edit within the same dates keeps the drawn scale.
  const start = resolved?.start;
  const end = resolved?.end;
  const isHostRange = resolved !== null && resolved === range;
  const bounds = useMemo(
    () => (isHostRange && start && end ? { start, end } : undefined),
    [isHostRange, start, end],
  );
  const axis = useMemo(
    () => (start && end ? createTimelineAxis({ start, end }, scale, week) : null),
    [start, end, scale, week],
  );
  const cells = useMemo(() => {
    if (!axis) return null;
    const { major, minor } = timelineScales[scale];
    return { major: resolveScaleCells(axis, major), minor: resolveScaleCells(axis, minor) };
  }, [axis, scale]);
  const rows = useMemo(
    () => (isChart ? flattenTimelineRows(sourceRows, expanded) : []),
    [isChart, sourceRows, expanded],
  );
  const itemsByRow = useMemo(
    () => (isChart && hasRowColumns ? groupByRow(items) : null),
    [isChart, hasRowColumns, items],
  );
  // Items are read once per `items`, and laid out once per geometry; a drag step rebuilds only
  // the drafted item and what touches it.
  // An item the host passes again keeps its placed object while its place stays.
  const [cache] = useState(createTimelineLayoutCache);
  const entries = useMemo(
    () => (isChart ? readTimelineEntries(items, cache) : null),
    [isChart, items, cache],
  );
  const placed = useMemo(
    () =>
      axis &&
      entries &&
      resolveTimelineLayout({ axis, rows, entries, dependencies, rowHeight }, cache),
    [axis, rows, entries, dependencies, rowHeight, cache],
  );
  const layout = useMemo(
    () =>
      axis &&
      entries &&
      placed &&
      applyTimelineDraft(placed, { axis, rows, entries, dependencies, rowHeight, draft }),
    [axis, rows, entries, placed, dependencies, rowHeight, draft],
  );
  return axis && cells && layout ? { axis, cells, rows, itemsByRow, layout, bounds } : null;
}
