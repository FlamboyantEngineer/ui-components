// Places the timeline's items on its visible rows and draws its dependencies (specs/TIMELINE.md).

import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import {
  isDependencyConflict,
  isInTimelineRange,
  type ItemDays,
  type ReadItem,
  readTimelineItem,
  resolveConnectorPath,
  resolveItemSpan,
  type TimelineAxis,
  type TimelineDependency,
  type TimelineItem,
} from './timeline-geometry.js';
import type { VisibleRow } from './timeline-rows.js';

/** An item on a visible row, with its edges in pixels. */
export interface PlacedItem {
  item: TimelineItem;
  /** The days drawn: the item's own, or a drag's draft. */
  read: ReadItem;
  /** The item's own days as the host gives them. */
  source: ReadItem;
  rowIndex: number;
  left: number;
  right: number;
}

/** The items an item depends on, and whether it starts before one of them ends. */
export interface ItemPredecessors {
  names: string[];
  hasConflict: boolean;
}

interface TimelineConnector {
  key: string;
  from: Key;
  to: Key;
  path: string;
  hasConflict: boolean;
}

export interface TimelineLayout {
  /** The placed items, by item id. */
  placed: ReadonlyMap<Key, PlacedItem>;
  /** The placed items of each visible row, by row id. */
  rowItems: ReadonlyMap<Key, readonly PlacedItem[]>;
  connectors: readonly TimelineConnector[];
  predecessors: ReadonlyMap<Key, ItemPredecessors>;
}

/** An item read once per `items`: its own days, `null` when they are unreadable. */
interface ReadTimelineEntry {
  item: TimelineItem;
  source: ReadItem | null;
}

interface TimelineLayoutOptions {
  axis: TimelineAxis;
  rows: readonly VisibleRow[];
  entries: ReadonlyMap<Key, ReadTimelineEntry>;
  dependencies: readonly TimelineDependency[];
  rowHeight: number;
}

interface DraftOptions extends TimelineLayoutOptions {
  /** A drag in progress, read in place of its item's days; the item itself stays the source. */
  draft: ItemDays | null;
}

type ReadLookup = (id: Key) => { item: TimelineItem; read: ReadItem | null } | undefined;

/**
 * What earlier layouts made, by item object: an item the host passes again keeps its read days and
 * its placed object while its place is the same, so its button need not render again
 * (UIC-TIMELINE-8.4). Predecessors are kept by item id while they say the same.
 */
export interface TimelineLayoutCache {
  entries: WeakMap<TimelineItem, ReadTimelineEntry>;
  placed: WeakMap<TimelineItem, PlacedItem>;
  predecessors: Map<Key, ItemPredecessors>;
  /** The last layout's predecessors, kept while every entry stays the same. */
  predecessorMap: ReadonlyMap<Key, ItemPredecessors> | null;
}

export function createTimelineLayoutCache(): TimelineLayoutCache {
  return {
    entries: new WeakMap(),
    placed: new WeakMap(),
    predecessors: new Map(),
    predecessorMap: null,
  };
}

/** Each item with its own days, read once for every layout of the same items. */
export function readTimelineEntries(
  items: readonly TimelineItem[],
  cache?: TimelineLayoutCache,
): Map<Key, ReadTimelineEntry> {
  return new Map(
    items.map((item) => {
      const known = cache?.entries.get(item);
      const entry = known ?? { item, source: readTimelineItem(item) };
      if (!known) cache?.entries.set(item, entry);
      return [item.id, entry];
    }),
  );
}

/** The placed object an earlier layout made for the same item at the same place, else this one. */
function keepPlaced(entry: PlacedItem, cache: TimelineLayoutCache | undefined): PlacedItem {
  const known = cache?.placed.get(entry.item);
  const isSame =
    known !== undefined &&
    known.source === entry.source &&
    known.rowIndex === entry.rowIndex &&
    known.left === entry.left &&
    known.right === entry.right;
  if (isSame) return known;
  cache?.placed.set(entry.item, entry);
  return entry;
}

/** The predecessors, each keeping the object an earlier layout made while it says the same. */
function keepPredecessors(
  predecessors: Map<Key, ItemPredecessors>,
  cache: TimelineLayoutCache | undefined,
): ReadonlyMap<Key, ItemPredecessors> {
  if (!cache) return predecessors;
  for (const [id, entry] of predecessors) {
    const known = cache.predecessors.get(id);
    if (known && isSamePredecessors(known, entry)) predecessors.set(id, known);
    else cache.predecessors.set(id, entry);
  }
  const last = cache.predecessorMap;
  const isSame =
    last !== null &&
    last.size === predecessors.size &&
    [...predecessors].every(([id, entry]) => last.get(id) === entry);
  if (isSame) return last;
  cache.predecessorMap = predecessors;
  return predecessors;
}

function collectPredecessors(
  read: ReadLookup,
  dependencies: readonly TimelineDependency[],
): Map<Key, ItemPredecessors> {
  const result = new Map<Key, ItemPredecessors>();
  for (const { from, to } of dependencies) {
    const source = read(from);
    const target = read(to);
    if (!source?.read || !target?.read) continue;
    const entry = result.get(to) ?? { names: [], hasConflict: false };
    entry.names.push(source.item.label);
    entry.hasConflict ||= isDependencyConflict(source.read, target.read);
    result.set(to, entry);
  }
  return result;
}

function centre(entry: PlacedItem, rowHeight: number) {
  return entry.rowIndex * rowHeight + rowHeight / 2;
}

function connect(
  source: PlacedItem,
  target: PlacedItem,
  rowHeight: number,
): Pick<TimelineConnector, 'path' | 'hasConflict'> {
  const points = {
    x1: source.right,
    y1: centre(source, rowHeight),
    x2: target.left,
    y2: centre(target, rowHeight),
  };
  return {
    path: resolveConnectorPath({ ...points, rowHeight }),
    hasConflict: isDependencyConflict(source.read, target.read),
  };
}

/**
 * The visible rows' items, placed on the axis in their rows by their own days, the connectors
 * between visible items, and each item's predecessors. Items whose row is hidden or whose first
 * day is not a date are left out; their dependencies still count toward descriptions.
 */
export function resolveTimelineLayout(
  options: TimelineLayoutOptions,
  cache?: TimelineLayoutCache,
): TimelineLayout {
  const { axis, rows, entries, dependencies, rowHeight } = options;
  const rowIndex = new Map(rows.map((entry, index) => [entry.row.id, index]));
  const placed = new Map<Key, PlacedItem>();
  const rowItems = new Map<Key, PlacedItem[]>(rows.map((entry) => [entry.row.id, []]));
  for (const { item, source } of entries.values()) {
    const index = rowIndex.get(item.rowId);
    if (!source || index === undefined || !isInTimelineRange(axis, source)) continue;
    const span = resolveItemSpan(axis, source);
    const entry = keepPlaced({ item, read: source, source, rowIndex: index, ...span }, cache);
    placed.set(item.id, entry);
    requireDefined(rowItems.get(item.rowId)).push(entry);
  }
  const connectors = dependencies.flatMap(({ from, to }) => {
    const [source, target] = [placed.get(from), placed.get(to)];
    if (!source || !target) return [];
    const key = JSON.stringify([toKeyIdentity(from), toKeyIdentity(to)]);
    return [{ key, from, to, ...connect(source, target, rowHeight) }];
  });
  const read: ReadLookup = (id) => {
    const entry = entries.get(id);
    return entry && { item: entry.item, read: entry.source };
  };
  const predecessors = keepPredecessors(collectPredecessors(read, dependencies), cache);
  return { placed, rowItems, connectors, predecessors };
}

function isSamePredecessors(a: ItemPredecessors | undefined, b: ItemPredecessors | undefined) {
  if (!a || !b) return a === b;
  return (
    a.hasConflict === b.hasConflict &&
    a.names.length === b.names.length &&
    a.names.every((name, index) => name === b.names[index])
  );
}

/** The predecessors with the draft read in, keeping the layout's map when nothing they say changed. */
function draftPredecessors(
  layout: TimelineLayout,
  options: DraftOptions & { draftRead: ReadItem | null },
): ReadonlyMap<Key, ItemPredecessors> {
  const { entries, dependencies, draft, draftRead } = options;
  if (!draft) return layout.predecessors;
  const touched = new Set<Key>([draft.id]);
  for (const { from, to } of dependencies) if (from === draft.id) touched.add(to);
  const read: ReadLookup = (id) => {
    const entry = entries.get(id);
    return entry && { item: entry.item, read: id === draft.id ? draftRead : entry.source };
  };
  const changed = collectPredecessors(
    read,
    dependencies.filter(({ to }) => touched.has(to)),
  );
  const differs = [...touched].some(
    (id) => !isSamePredecessors(changed.get(id), layout.predecessors.get(id)),
  );
  if (!differs) return layout.predecessors;
  const next = new Map(layout.predecessors);
  for (const id of touched) {
    const entry = changed.get(id);
    if (entry) next.set(id, entry);
    else next.delete(id);
  }
  return next;
}

/**
 * The layout with a drag's draft read in place of its item's days. Only the drafted item, its row's
 * list and the connectors and predecessors that touch it are rebuilt; every other placed item keeps
 * its identity, so the items that did not move need not render again.
 */
export function applyTimelineDraft(layout: TimelineLayout, options: DraftOptions): TimelineLayout {
  const { axis, entries, draft, rowHeight } = options;
  const entry = draft && entries.get(draft.id);
  if (!draft || !entry) return layout;
  const draftRead = readTimelineItem({ ...entry.item, ...draft });
  const predecessors = draftPredecessors(layout, { ...options, draftRead });
  const base = layout.placed.get(draft.id);
  // A drag out of the range keeps its item, held at the range's end, until it is released.
  if (!base || !draftRead) return { ...layout, predecessors };
  const moved: PlacedItem = { ...base, read: draftRead, ...resolveItemSpan(axis, draftRead) };
  const placed = new Map(layout.placed).set(draft.id, moved);
  const rowItems = new Map(layout.rowItems);
  const rowId = entry.item.rowId;
  const row = requireDefined(layout.rowItems.get(rowId));
  rowItems.set(
    rowId,
    row.map((placedItem) => (placedItem === base ? moved : placedItem)),
  );
  const connectors = layout.connectors.map((connector) => {
    if (connector.from !== draft.id && connector.to !== draft.id) return connector;
    const source = requireDefined(placed.get(connector.from));
    const target = requireDefined(placed.get(connector.to));
    return { ...connector, ...connect(source, target, rowHeight) };
  });
  return { placed, rowItems, connectors, predecessors };
}
