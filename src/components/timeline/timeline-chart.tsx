'use client';

import { memo, useId, useRef } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { ChunkWindow } from '../../utils/use-chunk-window.js';
import { isSameArray } from '../../utils/use-stable-array.js';
import { ExpandToggle } from '../expand-toggle/expand-toggle.js';
import { TimelineRowBodies } from './timeline-body.js';
import { renderTimelineChunks, useTimelineWindow } from './timeline-chunks.js';
import {
  type ItemDays,
  type TimelineAxis,
  type TimelineItem,
  type TimelineItemChange,
  type TimelineScale,
  toInlineStart,
} from './timeline-geometry.js';
import { TimelineHeader } from './timeline-header.js';
import { timelineHooks as hooks } from './timeline-hooks.js';
import type { TimelineItemMenuOptions } from './timeline-item-menu.js';
import type { ItemPredecessors, TimelineLayout } from './timeline-layout.js';
import {
  type TimelineRowColumnEntry,
  TimelineRowHeadings,
  TimelineRowValues,
} from './timeline-row-columns.js';
import type { VisibleRow } from './timeline-rows.js';
import { useItemFocus } from './use-item-focus.js';
import type { TimelineChartModel } from './use-timeline-chart.js';

/** How the chart selects items, edits them and expands groups. */
export interface TimelineChartActions {
  isSelectable: boolean;
  selectedKeys: ReadonlySet<Key>;
  onToggleSelection: (id: Key) => void;
  canChange: (item: TimelineItem, change: TimelineItemChange) => boolean;
  onDraft: (days: ItemDays | null) => void;
  onCommit: (item: TimelineItem, days: ItemDays) => void;
  onExpandedChange: (id: Key, isExpanded: boolean) => void;
  itemMenu: TimelineItemMenuOptions;
}

interface TimelineChartProps extends TimelineChartModel {
  scale: TimelineScale;
  rowHeight: number;
  /** The day the today marker marks, or `null` for no marker. */
  today: string | null;
  actions: TimelineChartActions;
  /** The row properties beside the row names. */
  rowColumns: readonly TimelineRowColumnEntry[];
}

interface RowListProps extends Pick<TimelineChartProps, 'rowColumns' | 'itemsByRow'> {
  rows: readonly VisibleRow[];
  layout: TimelineLayout;
  rowHeight: number;
  labelId: (index: number) => string;
  onExpandedChange: (id: Key, isExpanded: boolean) => void;
  onRowFocus: (id: string, row: HTMLDivElement) => void;
  window: ChunkWindow;
}

interface RowLabelProps extends Pick<
  RowListProps,
  'rowColumns' | 'rowHeight' | 'onExpandedChange' | 'onRowFocus'
> {
  entry: VisibleRow;
  /** Watches the label for nearing the view and holding focus while rows draw in chunks. */
  watch: (element: Element | null) => void;
  labelId: string;
  items: readonly TimelineItem[];
  predecessors: ReadonlyMap<Key, ItemPredecessors>;
}

/** One row's name, toggle and properties; it renders again only when what it shows changes. */
const TimelineRowLabel = /* @__PURE__ */ memo(function TimelineRowLabel({
  entry: { row, level, hasChildren, isExpanded },
  watch,
  labelId,
  rowHeight,
  onExpandedChange,
  onRowFocus,
  rowColumns,
  items,
  predecessors,
}: RowLabelProps) {
  return (
    <div
      ref={watch}
      onFocus={(event) => onRowFocus(toKeyIdentity(row.id), event.currentTarget)}
      {...hooks.slot('row-label', { group: hasChildren, expanded: isExpanded })}
      style={{ height: rowHeight, ...measuredProperty('timeline-level', String(level)) }}
    >
      <ExpandToggle
        className={hooks.slotClass('toggle')}
        isExpandable={hasChildren}
        isExpanded={isExpanded}
        label={row.label}
        onExpandedChange={(next) => onExpandedChange(row.id, next)}
      />
      <span {...hooks.slot('row-name')} id={labelId}>
        {row.label}
      </span>
      <TimelineRowValues
        columns={rowColumns}
        context={{ row, items, isGroup: hasChildren }}
        predecessors={predecessors}
      />
    </div>
  );
}, isSameRowLabel);

/**
 * Whether a row label shows the same: its own items are the same objects, and their predecessors
 * are, so a change to another row's items or dependencies leaves it alone; a column list rebuilt
 * with the same columns is the same.
 */
function isSameRowLabel(previous: RowLabelProps, next: RowLabelProps): boolean {
  const { items, predecessors, rowColumns, ...rest } = next;
  const { items: previousItems, predecessors: previousPredecessors, ...previousRest } = previous;
  const { rowColumns: previousColumns, ...previousOthers } = previousRest;
  return (
    isShallowEqual(rest, previousOthers) &&
    isSameArray(rowColumns, previousColumns) &&
    isSameArray(items, previousItems) &&
    items.every((item) => predecessors.get(item.id) === previousPredecessors.get(item.id))
  );
}

const noItems: readonly TimelineItem[] = [];

/** The row names at the start, pinned to the viewport's start while the chart scrolls sideways. */
function TimelineRowList({
  rows,
  layout,
  rowHeight,
  labelId,
  onExpandedChange,
  onRowFocus,
  rowColumns,
  itemsByRow,
  window,
}: RowListProps) {
  const isRtl = useLocale().direction === 'rtl';
  return (
    <div
      {...hooks.slot('list', { columns: rowColumns.length > 0 })}
      style={{ position: 'sticky', ...toInlineStart(0, isRtl), zIndex: 1 }}
    >
      {renderTimelineChunks({
        window,
        rows,
        rowHeight,
        part: 'list',
        readText: (entry) => entry.row.label,
        renderRow: (entry, index) => (
          <TimelineRowLabel
            key={toKeyIdentity(entry.row.id)}
            entry={entry}
            watch={window.watchRow(index, 'list')}
            labelId={labelId(index)}
            rowHeight={rowHeight}
            onExpandedChange={onExpandedChange}
            onRowFocus={onRowFocus}
            rowColumns={rowColumns}
            items={itemsByRow?.get(entry.row.id) ?? noItems}
            predecessors={layout.predecessors}
          />
        ),
      })}
    </div>
  );
}

/** Gridlines at the starts of the scale's units and the today marker, behind the rows. */
const TimelineGuides = /* @__PURE__ */ memo(function TimelineGuides({
  axis,
  cells,
  today,
}: Pick<TimelineChartProps, 'axis' | 'cells' | 'today'>) {
  const isRtl = useLocale().direction === 'rtl';
  const majorStarts = new Set(cells.major.map((cell) => cell.start));
  const isTodayShown = today !== null && today >= axis.range.start && today <= axis.range.end;
  return (
    <>
      {cells.minor.map((cell) => (
        <span
          key={cell.start}
          {...hooks.slot('gridline', { major: majorStarts.has(cell.start) })}
          style={{ position: 'absolute', top: 0, bottom: 0, ...toInlineStart(cell.left, isRtl) }}
          aria-hidden="true"
        />
      ))}
      {isTodayShown ? (
        <span
          {...hooks.slot('today')}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            ...toInlineStart(axis.scale.map(today) + axis.dayWidth / 2, isRtl),
          }}
          aria-hidden="true"
        />
      ) : null}
    </>
  );
});

/** The dependency connectors, drawn behind the items. */
function TimelineConnectors({
  axis,
  layout,
  height,
}: {
  axis: TimelineAxis;
  layout: TimelineLayout;
  height: number;
}) {
  const isRtl = useLocale().direction === 'rtl';
  return (
    <svg
      {...hooks.slot('connectors')}
      width={axis.width}
      height={height}
      style={{ position: 'absolute', top: 0, ...toInlineStart(0, isRtl), pointerEvents: 'none' }}
      aria-hidden="true"
      focusable="false"
    >
      {/* Paths run from the axis's start; right to left they are mirrored onto the flipped axis. */}
      <g transform={isRtl ? `translate(${axis.width} 0) scale(-1 1)` : undefined}>
        {layout.connectors.map((connector) => (
          <path
            key={connector.key}
            {...hooks.slot('connector', { conflict: connector.hasConflict })}
            d={connector.path}
            fill="none"
          />
        ))}
      </g>
    </svg>
  );
}

/**
 * The scrolling chart: a viewport holding the pinned corner, time scale and row list around the
 * rows of bars, milestones and dependency connectors.
 */
export function TimelineChart({
  axis,
  cells,
  scale,
  rows,
  layout,
  rowHeight,
  today,
  actions,
  rowColumns,
  itemsByRow,
  bounds,
}: TimelineChartProps) {
  const isRtl = useLocale().direction === 'rtl';
  const baseId = useId();
  const labelId = (index: number) => `${baseId}-row-${index}`;
  // Over 100 rows, only the chunks near the view draw (UIC-TIMELINE-1.14).
  const { window, focusWithinProps, onRowFocus } = useTimelineWindow(rows);
  const viewportRef = useRef<HTMLDivElement>(null);
  const register = useItemFocus(viewportRef, { rows, rowItems: layout.rowItems });
  return (
    <div ref={viewportRef} {...hooks.slot('viewport')} {...focusWithinProps}>
      <div {...hooks.slot('canvas')} style={{ gridTemplateColumns: `auto ${axis.width}px` }}>
        <div
          {...hooks.slot('corner', { columns: rowColumns.length > 0 })}
          style={{ position: 'sticky', top: 0, ...toInlineStart(0, isRtl), zIndex: 3 }}
        >
          <TimelineRowHeadings columns={rowColumns} />
        </div>
        <TimelineHeader axis={axis} scale={scale} cells={cells} />
        <TimelineRowList
          rows={rows}
          layout={layout}
          rowColumns={rowColumns}
          itemsByRow={itemsByRow}
          rowHeight={rowHeight}
          labelId={labelId}
          onExpandedChange={actions.onExpandedChange}
          onRowFocus={onRowFocus}
          window={window}
        />
        <div
          {...hooks.slot('body')}
          style={{
            position: 'relative',
            zIndex: 0,
            width: axis.width,
            height: rows.length * rowHeight,
          }}
        >
          <TimelineGuides axis={axis} cells={cells} today={today} />
          <TimelineConnectors axis={axis} layout={layout} height={rows.length * rowHeight} />
          <TimelineRowBodies
            rows={rows}
            layout={layout}
            axis={axis}
            scale={scale}
            rowHeight={rowHeight}
            actions={actions}
            bounds={bounds}
            labelId={labelId}
            onRowFocus={onRowFocus}
            window={window}
            register={register}
          />
        </div>
      </div>
    </div>
  );
}
