'use client';

import { memo, useId } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { isSameArray } from '../../utils/use-stable-array.js';
import { ExpandToggle } from '../expand-toggle/expand-toggle.js';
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
import { TimelineItemButton } from './timeline-item.js';
import type { TimelineItemMenuOptions } from './timeline-item-menu.js';
import type { ItemPredecessors, TimelineLayout } from './timeline-layout.js';
import {
  type TimelineRowColumnEntry,
  TimelineRowHeadings,
  TimelineRowValues,
} from './timeline-row-columns.js';
import type { VisibleRow } from './timeline-rows.js';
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
}

interface RowLabelProps extends Pick<
  RowListProps,
  'rowColumns' | 'rowHeight' | 'onExpandedChange'
> {
  entry: VisibleRow;
  labelId: string;
  items: readonly TimelineItem[];
  predecessors: ReadonlyMap<Key, ItemPredecessors>;
}

/** One row's name, toggle and properties; it renders again only when what it shows changes. */
const TimelineRowLabel = memo(function TimelineRowLabel({
  entry: { row, level, hasChildren, isExpanded },
  labelId,
  rowHeight,
  onExpandedChange,
  rowColumns,
  items,
  predecessors,
}: RowLabelProps) {
  return (
    <div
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
  rowColumns,
  itemsByRow,
}: RowListProps) {
  const isRtl = useLocale().direction === 'rtl';
  return (
    <div
      {...hooks.slot('list', { columns: rowColumns.length > 0 })}
      style={{ position: 'sticky', ...toInlineStart(0, isRtl), zIndex: 1 }}
    >
      {rows.map((entry, index) => (
        <TimelineRowLabel
          key={toKeyIdentity(entry.row.id)}
          entry={entry}
          labelId={labelId(index)}
          rowHeight={rowHeight}
          onExpandedChange={onExpandedChange}
          rowColumns={rowColumns}
          items={itemsByRow?.get(entry.row.id) ?? noItems}
          predecessors={layout.predecessors}
        />
      ))}
    </div>
  );
}

/** Gridlines at the starts of the scale's units and the today marker, behind the rows. */
const TimelineGuides = memo(function TimelineGuides({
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
  return (
    <div {...hooks.slot('viewport')}>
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
          {rows.map(({ row }, index) => (
            <div
              key={toKeyIdentity(row.id)}
              {...hooks.slot('row')}
              role="group"
              aria-labelledby={labelId(index)}
              style={{ position: 'relative', height: rowHeight }}
            >
              {layout.rowItems.get(row.id)?.map((placed) => (
                <TimelineItemButton
                  key={toKeyIdentity(placed.item.id)}
                  placed={placed}
                  predecessors={layout.predecessors.get(placed.item.id)}
                  scale={scale}
                  dayWidth={axis.dayWidth}
                  canMove={actions.canChange(placed.item, 'move')}
                  canResize={placed.read.kind === 'bar' && actions.canChange(placed.item, 'resize')}
                  isSelectable={actions.isSelectable}
                  isSelected={actions.selectedKeys.has(placed.item.id)}
                  onToggle={actions.onToggleSelection}
                  menu={actions.itemMenu}
                  onDraft={actions.onDraft}
                  onCommit={actions.onCommit}
                  bounds={bounds}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
