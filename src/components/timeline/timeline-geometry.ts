// Pure timeline layout: the range and axis, scale header cells, item spans, item changes from keys
// and drags, and dependency connector paths (specs/TIMELINE.md).

import type { Key, Tone } from '../../core/props.js';
import { clamp } from '../../utils/clamp.js';
import { findDensestSpan } from '../../utils/find-densest-span.js';
import { isPlanningDate, planningDateRange } from '../../utils/planning-dates.js';
import { requireDefined } from '../../utils/require-defined.js';
import {
  addTimeUnits,
  createTimeScale,
  floorToTimeUnit,
  type TimeScale,
  type TimeScaleUnit,
  type TimeScaleWeekday,
} from '../../utils/time-scale.js';
import type { AvatarIdentity } from '../avatar/avatar.js';

/** The zoom level: the calendar unit of the scale's lower header row and of a keyboard step. */
export type TimelineScale = 'day' | 'week' | 'month' | 'quarter';

/** A `bar` spans its first to its last day; a `milestone` marks one day. */
export type TimelineItemKind = 'bar' | 'milestone';

/** A person an item is assigned to: their identity, drawn as an avatar, and a stable id. */
export interface TimelinePerson extends AvatarIdentity {
  id: Key;
}

/** An item on a row: a bar or a milestone. */
export interface TimelineItem {
  /** Identifies the item. */
  id: Key;
  /** The row it sits on. */
  rowId: Key;
  /** Its name, shown on it and read as its accessible name. */
  label: string;
  /** The first day (`YYYY-MM-DD`), or a milestone's day. */
  start: string;
  /** A bar's last day, included (`YYYY-MM-DD`). Missing or before `start`, the bar lasts one day. */
  end?: string | undefined;
  /** Defaults to `bar`. */
  kind?: TimelineItemKind | undefined;
  /** How far a bar has come, from 0 to 1. */
  progress?: number | undefined;
  /** The item's tone, published for the stylesheet. Defaults to `neutral`. */
  tone?: Tone | undefined;
  /** Keeps the item from being moved or resized. */
  isReadOnly?: boolean | undefined;
  /** The people the item is assigned to, in the order to show them. */
  assignees?: readonly TimelinePerson[] | undefined;
  /** Where the item's own page or card is, linked from the table view and the item editor. */
  href?: string | undefined;
}

/** What a reader may do to an item: `move` it, keeping its length, or `resize` one end of a bar. */
export type TimelineItemChange = 'move' | 'resize';

/** An item's days during and after a move or a resize. A milestone's `end` equals its `start`. */
export interface ItemDays {
  id: Key;
  start: string;
  end: string;
}

/** A finish-to-start dependency: `to` follows `from`. */
export interface TimelineDependency {
  from: Key;
  to: Key;
}

/** The days a timeline shows, both included, as `YYYY-MM-DD` dates. */
export interface TimelineRange {
  start: string;
  end: string;
}

/** What a dragged pointer grabbed: the whole item, or one end of a bar. */
export type TimelineDragEdge = 'move' | 'start' | 'end';

/** An item read with its kind and a last day never before its first. */
export interface ReadItem {
  id: Key;
  kind: TimelineItemKind;
  start: string;
  end: string;
}

/** The horizontal geometry: a UTC time scale from the first day to the day after the last. */
export interface TimelineAxis {
  scale: TimeScale;
  range: TimelineRange;
  /** The day after the range's last day, where the scale ends. */
  until: string;
  dayWidth: number;
  width: number;
}

/** A cell of a scale header row: the unit's first day (or the range's) and its extent, in pixels. */
interface TimelineScaleCell {
  start: string;
  left: number;
  width: number;
}

export interface TimelineScaleCells {
  major: readonly TimelineScaleCell[];
  minor: readonly TimelineScaleCell[];
}

interface ConnectorPoints {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  rowHeight: number;
}

interface ScalePlan {
  /** Pixels per day. */
  dayWidth: number;
  /** The unit of the upper header row. */
  major: TimeScaleUnit;
  /** The unit of the lower header row, the gridlines and a keyboard step. */
  minor: TimeScaleUnit;
  /** About how many days that unit lasts. */
  minorDays: number;
}

const dayLength = 86_400_000;
/** The most units of the scale an axis taken from the items spans, each a header cell and a gridline. */
const longestSpan = 2_000;
const connectorGap = 8;
const arrowSize = 4;

/** The scale plans of the zoom levels. */
export const timelineScales: Readonly<Record<TimelineScale, ScalePlan>> = {
  day: { dayWidth: 32, major: 'month', minor: 'day', minorDays: 1 },
  week: { dayWidth: 16, major: 'month', minor: 'week', minorDays: 7 },
  month: { dayWidth: 4, major: 'year', minor: 'month', minorDays: 30 },
  quarter: { dayWidth: 1.5, major: 'year', minor: 'quarter', minorDays: 91 },
};

/**
 * Whether a text is a real `YYYY-MM-DD` date inside the supported planning range, where the units
 * around it and the day after it are real dates too.
 */
const isTimelineDate = isPlanningDate;

function countDays(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / dayLength);
}

/** An item's kind and days; `null` when its first day is not a date. */
export function readTimelineItem(item: TimelineItem): ReadItem | null {
  if (!isTimelineDate(item.start)) return null;
  const kind = item.kind ?? 'bar';
  const end = kind === 'bar' && isTimelineDate(item.end) && item.end > item.start;
  return { id: item.id, kind, start: item.start, end: end ? requireDefined(item.end) : item.start };
}

/**
 * A bar's progress as a share from 0 to 1, clamped, or `undefined` when there is none: for a
 * milestone, and for a missing or non-finite value. The chart and the table read it alike.
 */
export function readTimelineProgress(item: TimelineItem): number | undefined {
  const { progress, kind = 'bar' } = item;
  if (kind !== 'bar' || typeof progress !== 'number' || !Number.isFinite(progress))
    return undefined;
  return clamp(progress, 0, 1);
}

/** A `YYYY-MM-DD` date as a count of days since 1970-01-01, and back. */
const toDayNumber = (date: string) => Date.parse(date) / dayLength;
const toDayText = (day: number) => new Date(day * dayLength).toISOString().slice(0, 10);

/**
 * The items' first to last day, `null` without a readable item. A span of more than `longestSpan`
 * units of the scale is cut to the stretch in which the most items start: one placeholder date (a
 * year 1, a year 9999) would otherwise make the axis centuries long, all of it drawn.
 */
function findItemDays(items: readonly TimelineItem[], scale: TimelineScale): TimelineRange | null {
  const read = items.map(readTimelineItem).filter((item) => item !== null);
  const longest = longestSpan * timelineScales[scale].minorDays;
  const starts = findDensestSpan(
    read.map((item) => toDayNumber(item.start)),
    longest,
  );
  if (!starts) return null;
  let last = starts.last;
  for (const item of read) {
    const start = toDayNumber(item.start);
    if (start < starts.first || start > starts.last) continue;
    last = Math.max(last, toDayNumber(item.end));
  }
  return { start: toDayText(starts.first), end: toDayText(Math.min(last, starts.first + longest)) };
}

/**
 * The caller's range when it is readable; otherwise the items' first to last day (today when there
 * are none, and at most `longestSpan` units of the scale), widened to whole units of the scale plus one unit on each side. `null` when there is
 * neither a range nor an item and today is unknown, before the clock may be read.
 */
export function resolveTimelineRange(options: {
  range: TimelineRange | undefined;
  items: readonly TimelineItem[];
  scale: TimelineScale;
  today: string | null;
  week: TimelineWeekStart;
}): TimelineRange | null {
  const { range, items, scale, today, week } = options;
  if (range && isTimelineDate(range.start) && isTimelineDate(range.end)) {
    if (range.end >= range.start) return range;
  }
  const days = findItemDays(items, scale);
  const from = days?.start ?? today;
  const to = days?.end ?? today;
  if (from === null || to === null) return null;
  const unit = timelineScales[scale].minor;
  const first = floorToTimeUnit(from, unit, week);
  const last = floorToTimeUnit(to, unit, week);
  return {
    start: addTimeUnits(first, unit, -1),
    end: addTimeUnits(addTimeUnits(last, unit, 2), 'day', -1),
  };
}

/** Where weeks start: on `firstDayOfWeek` when given, else on the locale's first day. */
interface TimelineWeekStart {
  locale: string;
  firstDayOfWeek?: TimeScaleWeekday | undefined;
}

export function createTimelineAxis(
  range: TimelineRange,
  scale: TimelineScale,
  week: TimelineWeekStart,
): TimelineAxis {
  const { dayWidth } = timelineScales[scale];
  const until = addTimeUnits(range.end, 'day', 1);
  const width = countDays(range.start, until) * dayWidth;
  const timeScale = createTimeScale({
    domain: [range.start, until],
    range: [0, width],
    timeZone: 'UTC',
    ...week,
  });
  return { scale: timeScale, range, until, dayWidth, width };
}

/** The cells of a header row of `unit`: whole units, with partial ones at the range's ends. */
export function resolveScaleCells(axis: TimelineAxis, unit: TimeScaleUnit): TimelineScaleCell[] {
  const starts: Array<{ value: string; position: number }> = axis.scale
    .ticks({ unit })
    .filter((tick) => tick.value < axis.until);
  if (starts[0]?.value !== axis.range.start) {
    starts.unshift({ value: axis.range.start, position: 0 });
  }
  return starts.map(({ value: start, position: left }, index) => ({
    start,
    left,
    width: (starts[index + 1]?.position ?? axis.width) - left,
  }));
}

/** A bar's left and right edges, or a milestone's day centre as both, in pixels. */
export function resolveItemSpan(axis: TimelineAxis, item: ReadItem) {
  const left = axis.scale.map(item.start);
  if (item.kind === 'milestone') {
    const center = left + axis.dayWidth / 2;
    return { left: center, right: center };
  }
  // A bar that crosses an end of the range is cut at it, so nothing reaches past the axis.
  const right = axis.scale.map(addTimeUnits(item.end, 'day', 1));
  return { left: clamp(left, 0, axis.width), right: clamp(right, 0, axis.width) };
}

/** Whether any day of the item falls in the axis's range, so the chart draws it. */
export function isInTimelineRange(axis: TimelineAxis, item: ReadItem): boolean {
  return item.end >= axis.range.start && item.start <= axis.range.end;
}

/**
 * A physical inline offset from the axis's start: from the left, or from the right on a
 * right-to-left axis. Physical rather than logical, so every renderer and test reads it the same.
 */
export function toInlineStart(
  offset: number,
  isRtl: boolean,
): { left: number } | { right: number } {
  return isRtl ? { right: offset } : { left: offset };
}

/** Whether any day of `days` falls in `bounds`; with no bounds, always. */
function keepsADay(days: Pick<ItemDays, 'start' | 'end'>, bounds: TimelineRange | undefined) {
  return !bounds || (days.end >= bounds.start && days.start <= bounds.end);
}

/**
 * The change an arrow key asks for: Left and Right move the item by one unit of the scale, keeping
 * a bar's length in days; with Shift they move a bar's last day, never before its first. On a
 * right-to-left axis Left moves later and Right earlier. `null` for any other key, for Shift with a
 * milestone, and for a step that would leave no day of the item in `bounds` (the host's range), so
 * the item never leaves the chart under the keys.
 */
export function resolveKeyboardChange(
  item: ReadItem,
  key: { key: string; shiftKey: boolean; isRtl?: boolean | undefined },
  { scale, bounds }: { scale: TimelineScale; bounds?: TimelineRange | undefined },
): ItemDays | null {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[key.key];
  if (step === undefined) return null;
  const direction = key.isRtl ? -step : step;
  const unit = timelineScales[scale].minor;
  if (key.shiftKey) {
    if (item.kind === 'milestone') return null;
    const end = addTimeUnits(item.end, unit, direction);
    if (!isTimelineDate(end)) return null;
    const next = { id: item.id, start: item.start, end: end < item.start ? item.start : end };
    return keepsADay(next, bounds) ? next : null;
  }
  const start = addTimeUnits(item.start, unit, direction);
  const end = addTimeUnits(item.end, 'day', countDays(item.start, start));
  // A move past the supported planning range is refused, keeping the item where it is.
  if (!isTimelineDate(start) || !isTimelineDate(end)) return null;
  return keepsADay({ start, end }, bounds) ? { id: item.id, start, end } : null;
}

/**
 * The change a pointer drag of `days` whole days asks for, by what it grabbed. The drag stops at
 * the ends of the supported planning range, and where the item would keep no day in `bounds` (the
 * host's range).
 */
export function resolveDragChange(
  item: ReadItem,
  {
    edge,
    days,
    bounds,
  }: { edge: TimelineDragEdge; days: number; bounds?: TimelineRange | undefined },
): ItemDays {
  const earliest = countDays(item.start, planningDateRange.start);
  const latest = countDays(item.end, planningDateRange.end);
  // The last day may not go before the bounds' first, nor the first day past the bounds' last.
  const endLeast = bounds ? countDays(item.end, bounds.start) : -Infinity;
  const startMost = bounds ? countDays(item.start, bounds.end) : Infinity;
  const shift = (date: string, least: number, most: number) =>
    addTimeUnits(date, 'day', Math.min(Math.max(days, least), most));
  if (edge === 'start') {
    const start = shift(item.start, earliest, startMost);
    return { id: item.id, start: start > item.end ? item.end : start, end: item.end };
  }
  if (edge === 'end') {
    const end = shift(item.end, endLeast, latest);
    return { id: item.id, start: item.start, end: end < item.start ? item.start : end };
  }
  const least = Math.max(earliest, endLeast);
  const most = Math.min(latest, startMost);
  return {
    id: item.id,
    start: shift(item.start, least, most),
    end: shift(item.end, least, most),
  };
}

/** A dependency is in conflict when the item that follows starts before the one it follows ends. */
export function isDependencyConflict(from: ReadItem, to: ReadItem): boolean {
  return to.start < from.end;
}

/**
 * An orthogonal connector from the end of one item to the start of another, ending in an arrow
 * head. When the target starts too close or before the source ends, the path steps back along the
 * boundary of the target's row.
 */
export function resolveConnectorPath({ x1, y1, x2, y2, rowHeight }: ConnectorPoints): string {
  const out = x1 + connectorGap;
  const head = `M${x2 - arrowSize},${y2 - arrowSize}L${x2},${y2}L${x2 - arrowSize},${y2 + arrowSize}`;
  if (x2 - x1 >= 2 * connectorGap) {
    const line = y1 === y2 ? `M${x1},${y1}H${x2}` : `M${x1},${y1}H${out}V${y2}H${x2}`;
    return line + head;
  }
  const boundary = y2 > y1 ? y2 - rowHeight / 2 : y2 + rowHeight / 2;
  return `M${x1},${y1}H${out}V${boundary}H${x2 - connectorGap}V${y2}H${x2}${head}`;
}

/**
 * The item as the host stores it with new days: a bar keeps its own `end` field set to its last
 * day, and a milestone, which has none, gets none.
 */
export function applyItemDays(item: TimelineItem, days: ItemDays): TimelineItem {
  if ((item.kind ?? 'bar') === 'milestone') {
    const { end: _end, ...rest } = item;
    return { ...rest, start: days.start };
  }
  return { ...item, start: days.start, end: days.end };
}
