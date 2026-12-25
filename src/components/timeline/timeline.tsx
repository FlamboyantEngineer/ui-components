'use client';

import { lazy, Suspense, useMemo, useState } from 'react';
import { useToday } from '../../core/clock.js';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps, ExpansionProps, SelectionProps } from '../../core/events.js';
import type { BaseProps, Key, RefProps, Selection, SelectionMode } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, timelineStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import { readSizeProp } from '../../utils/number-props.js';
import type { TimeScaleWeekday } from '../../utils/time-scale.js';
import { useKeySelection, useKeySet } from '../../utils/use-key-set.js';
import { useLatest } from '../../utils/use-latest.js';
import { TimelineChart, type TimelineChartActions } from './timeline-chart.js';
import {
  applyItemDays,
  type ItemDays,
  type TimelineDependency,
  type TimelineItem,
  type TimelineItemChange,
  type TimelineRange,
  type TimelineScale,
} from './timeline-geometry.js';
import { timelineHooks as hooks } from './timeline-hooks.js';
import type { TimelineItemMenu } from './timeline-item-menu.js';
import type { TimelineRowColumnEntry } from './timeline-row-columns.js';
import { collectGroupKeys, type TimelineRow } from './timeline-rows.js';
import type { TimelineTableProps } from './timeline-table.js';
import { useTimelineChart } from './use-timeline-chart.js';

export type {
  TimelineDependency,
  TimelineItem,
  TimelineItemChange,
  TimelineItemKind,
  TimelinePerson,
  TimelineRange,
  TimelineScale,
} from './timeline-geometry.js';
export type { TimelineItemMenu } from './timeline-item-menu.js';
export type {
  TimelineRowColumn,
  TimelineRowColumnEntry,
  TimelineRowColumnKind,
  TimelineRowContext,
} from './timeline-row-columns.js';
export type { TimelineRow } from './timeline-rows.js';

// Loaded when a timeline first shows its table view, so a chart does not download the table.
const LazyTimelineTable = lazy(async () => ({
  default: (await import('./timeline-table.js')).TimelineTable,
}));

/** The table view, empty until it has loaded, with the timeline's selection. */
function TimelineTable({
  selection,
  ...props
}: Omit<TimelineTableProps, 'selectionMode' | 'selectedKeys' | 'onSelectionChange'> & {
  selection: ReturnType<typeof useItemSelection>;
}) {
  return (
    <Suspense>
      <LazyTimelineTable
        {...props}
        selectionMode={selection.selectionMode}
        selectedKeys={selection.selected}
        onSelectionChange={selection.replace}
      />
    </Suspense>
  );
}

/** `chart` draws the items on the time scale; `table` lists them in a table. */
export type TimelineView = 'chart' | 'table';

export interface TimelineProps
  extends
    BaseProps,
    AriaLabellingProps,
    Pick<
      SelectionProps,
      'selectionMode' | 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange'
    >,
    ExpansionProps,
    RefProps<HTMLDivElement> {
  /** The rows, top to bottom; rows with children are groups that collapse. */
  rows: readonly TimelineRow[];
  /** The bars and milestones, each on a row. */
  items: readonly TimelineItem[];
  /** Finish-to-start dependencies, drawn as connectors between items. */
  dependencies?: readonly TimelineDependency[] | undefined;
  /** The zoom level. Defaults to `week`. */
  scale?: TimelineScale | undefined;
  /** The days shown. Defaults to the items' days widened to whole units of the scale, plus one on each side. */
  range?: TimelineRange | undefined;
  /**
   * The day weeks start on in the `week` scale's columns, its keyboard steps and the padded range:
   * `mon` for ISO weeks. Defaults to the locale's first day of the week.
   */
  firstDayOfWeek?: TimeScaleWeekday | undefined;
  /**
   * The clock that decides today, which the today marker marks. Defaults to the provider's, else
   * the current time; a server render and its hydration draw no marker.
   */
  getNow?: (() => Date) | undefined;
  /** The time zone that decides which day today is. Defaults to the provider's, else the browser's. */
  timeZone?: string | undefined;
  /** The chart or the table view. Defaults to `chart`. */
  view?: TimelineView | undefined;
  /**
   * The height of every row, in pixels. Defaults to 36. A host whose type scales with the reader's
   * font size scales it too.
   */
  rowHeight?: number | undefined;
  /**
   * Called with an item moved or resized by a drag or a key, and the item as it was. The host owns
   * the items: the chart shows the change once `items` holds it. Without it, or for an item marked
   * `isReadOnly`, items stay put. A milestone's new item has no `end`.
   */
  onItemChange?: ((next: TimelineItem, previous: TimelineItem) => void) | undefined;
  /**
   * Whether the reader may `move` an item or `resize` a bar from one end. Asked only while
   * `onItemChange` is given, for items not marked `isReadOnly`. Defaults to allowing both.
   */
  canChangeItem?: ((item: TimelineItem, change: TimelineItemChange) => boolean) | undefined;
  /**
   * The entries of an item's context menu in the chart, or a function of the item that returns
   * them. An item without entries keeps the browser's menu. Pair an Edit entry with
   * a host-owned form built from library fields.
   */
  itemMenu?: TimelineItemMenu | undefined;
  /** Called with the key of the entry chosen in an item's menu, and that item. */
  onItemMenuAction?: ((key: Key, item: TimelineItem) => void) | undefined;
  /**
   * Properties shown beside each row's name in the chart, in this order: the built-in `duration`
   * and `dependencies`, or the host's own columns. Defaults to none, the names alone.
   */
  rowColumns?: readonly TimelineRowColumnEntry[] | undefined;
}

type StoredSelection = ReadonlySet<Key> | 'all';

function toStored(keys: Iterable<Key> | 'all' | undefined): StoredSelection | undefined {
  if (keys === undefined) return undefined;
  return keys === 'all' ? 'all' : new Set(materializeIterator(keys));
}

/**
 * The selection as it applies now: the stored keys that name a current item, in item order, at
 * most one of them in single mode and none without selection. `all` stands for every current item.
 */
function resolveSelected(
  stored: StoredSelection,
  items: readonly TimelineItem[],
  selectionMode: SelectionMode,
): ReadonlySet<Key> {
  if (selectionMode === 'none') return new Set();
  const ids = items.map((item) => item.id);
  const present = stored === 'all' ? ids : ids.filter((id) => stored.has(id));
  return new Set(selectionMode === 'single' ? present.slice(0, 1) : present);
}

/**
 * The selected items, controlled or not, reconciled with the current items and mode, and a toggle
 * that selects or deselects one item from that reconciled selection.
 */
function useItemSelection(
  props: Pick<
    TimelineProps,
    'selectionMode' | 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange'
  >,
  items: readonly TimelineItem[],
) {
  const { selectionMode = 'none', onSelectionChange } = props;
  const [stored, setStored] = useControllableState<StoredSelection>(
    useKeySelection(props.selectedKeys),
    toStored(props.defaultSelectedKeys) ?? new Set(),
    onSelectionChange
      ? (keys) => onSelectionChange(new Set(resolveSelected(keys, items, selectionMode)))
      : undefined,
  );
  const selected = resolveSelected(stored, items, selectionMode);
  const toggle = (id: Key) => {
    const isSelected = selected.has(id);
    if (selectionMode === 'single') return setStored(new Set(isSelected ? [] : [id]));
    const next = new Set(selected);
    if (isSelected) next.delete(id);
    else next.add(id);
    setStored(next);
  };
  const replace = (keys: Selection) =>
    setStored(resolveSelected(keys === 'all' ? 'all' : new Set(keys), items, selectionMode));
  return { selectionMode, selected, toggle, replace };
}

/**
 * The expanded groups, controlled or not, and a change to one group. Without `expandedKeys` or
 * `defaultExpandedKeys`, every group is expanded but those the reader collapsed, so groups that
 * arrive after mounting start expanded too.
 */
function useRowExpansion(props: ExpansionProps, rows: readonly TimelineRow[]) {
  const { expandedKeys, defaultExpandedKeys, onExpandedChange } = props;
  const followsGroups = expandedKeys === undefined && defaultExpandedKeys === undefined;
  const [collapsed, setCollapsed] = useState<ReadonlySet<Key>>(() => new Set());
  const controlled = useKeySet(expandedKeys);
  const [stored, setStored] = useControllableState<ReadonlySet<Key>>(
    controlled,
    new Set(materializeIterator(defaultExpandedKeys ?? [])),
    onExpandedChange ? (keys) => onExpandedChange(new Set(keys)) : undefined,
  );
  const expanded = useMemo(
    () =>
      followsGroups ? new Set(collectGroupKeys(rows).filter((key) => !collapsed.has(key))) : stored,
    [rows, followsGroups, collapsed, stored],
  );
  const change = (id: Key, isExpanded: boolean) => {
    const next = new Set(expanded);
    if (isExpanded) next.add(id);
    else next.delete(id);
    if (!followsGroups) {
      setStored(next);
      return;
    }
    const nextCollapsed = new Set(collapsed);
    if (isExpanded) nextCollapsed.delete(id);
    else nextCollapsed.add(id);
    setCollapsed(nextCollapsed);
    onExpandedChange?.(next);
  };
  return { expanded, change };
}

const noColumns: readonly TimelineRowColumnEntry[] = [];
const noDependencies: readonly TimelineDependency[] = [];

/**
 * How the chart selects, edits and expands. The callbacks keep their identity across renders and
 * read the latest state and host callbacks, so items that did not change need not render again.
 */
function useChartActions(
  props: Pick<TimelineProps, 'onItemChange' | 'canChangeItem' | 'itemMenu' | 'onItemMenuAction'> &
    Pick<TimelineChartActions, 'onDraft'>,
  selection: ReturnType<typeof useItemSelection>,
  onExpandedChange: TimelineChartActions['onExpandedChange'],
): TimelineChartActions {
  const { onItemChange, canChangeItem, itemMenu, onDraft } = props;
  const latest = useLatest({ props, toggle: selection.toggle, onExpandedChange });
  const stable = useMemo(
    () => ({
      onToggleSelection: (id: Key) => latest.current.toggle(id),
      onCommit: (item: TimelineItem, days: ItemDays) =>
        latest.current.props.onItemChange?.(applyItemDays(item, days), item),
      onExpandedChange: (id: Key, isExpanded: boolean) =>
        latest.current.onExpandedChange(id, isExpanded),
      onMenuAction: (key: Key, item: TimelineItem) =>
        latest.current.props.onItemMenuAction?.(key, item),
    }),
    [latest],
  );
  const menu = useMemo(
    () => ({ entries: itemMenu, onAction: stable.onMenuAction }),
    [itemMenu, stable],
  );
  return {
    isSelectable: selection.selectionMode !== 'none',
    selectedKeys: selection.selected,
    onToggleSelection: stable.onToggleSelection,
    canChange: (item, change) =>
      onItemChange !== undefined && !item.isReadOnly && (canChangeItem?.(item, change) ?? true),
    onDraft,
    onCommit: stable.onCommit,
    onExpandedChange: stable.onExpandedChange,
    itemMenu: menu,
  };
}

/**
 * A Gantt-style timeline: rows of bars and milestones on a zoomable time scale, with progress,
 * dependency connectors, a today marker and collapsible row groups. Items move and resize by pointer
 * and keyboard, and the same items read as a table in the table view, which loads when first shown.
 */
export function Timeline({
  rows,
  items,
  dependencies = noDependencies,
  scale = 'week',
  range,
  firstDayOfWeek,
  getNow,
  timeZone,
  view = 'chart',
  rowHeight: rowHeightProp,
  onItemChange,
  canChangeItem,
  itemMenu,
  onItemMenuAction,
  rowColumns = noColumns,
  expandedKeys,
  defaultExpandedKeys,
  onExpandedChange,
  className,
  ...rest
}: TimelineProps) {
  const strings = useText(commonStrings, contentStrings, timelineStrings);
  const { locale } = useLocale();
  const { selectionMode, selectedKeys, defaultSelectedKeys, onSelectionChange, ...elementProps } =
    rest;
  const rowHeight = readSizeProp(rowHeightProp, 36, 'Timeline rowHeight');
  const selection = useItemSelection(rest, items);
  const expansion = useRowExpansion({ expandedKeys, defaultExpandedKeys, onExpandedChange }, rows);
  const [draft, setDraft] = useState<ItemDays | null>(null);
  const [isTableDrawn, setTableDrawn] = useState(false);
  const day = useToday(timeZone, getNow);
  const named = rest['aria-label'] !== undefined || rest['aria-labelledby'] !== undefined;
  const edits = { onItemChange, canChangeItem, itemMenu, onItemMenuAction, onDraft: setDraft };
  const actions = useChartActions(edits, selection, expansion.change);
  const chart = useTimelineChart({
    view,
    rows,
    expanded: expansion.expanded,
    items,
    draft,
    dependencies,
    range,
    scale,
    today: day,
    locale,
    firstDayOfWeek,
    rowHeight,
    hasRowColumns: rowColumns.length > 0,
  });
  return (
    <div
      role="group"
      aria-label={named ? undefined : strings.timeline}
      {...elementProps}
      {...hooks.root({ className, props: elementProps, data: { scale, view } })}
      aria-busy={!(view === 'table' ? isTableDrawn : chart) || undefined}
    >
      {view === 'table' ? (
        <TimelineTable
          onDrawn={setTableDrawn}
          label={rest['aria-label'] ?? (named ? undefined : strings.timeline)}
          labelledBy={rest['aria-labelledby']}
          rows={rows}
          items={items}
          selection={selection}
        />
      ) : chart ? (
        <TimelineChart
          {...chart}
          scale={scale}
          rowHeight={rowHeight}
          today={day}
          actions={actions}
          rowColumns={rowColumns}
        />
      ) : null}
    </div>
  );
}
