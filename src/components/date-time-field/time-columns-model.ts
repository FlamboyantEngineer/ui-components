// Columns, all represented in seconds since wall midnight. A selectable option carries the
// exact time it will write, so a click, a wheel step and the disabled state use the same limits.

import type { DateTimeFieldGranularity } from './date-values.js';

export interface TimeParts {
  hour: number;
  minute: number;
  second: number;
}

/** One continuous portion of the day. A clock change may split it into two. */
export interface DayBounds {
  min: number;
  max: number;
}

export type TimeColumnUnit = 'hour' | 'minute' | 'second' | 'dayPeriod';

interface TimeOption {
  id: number;
  /** The nearest allowed time within this option, or null if the option cannot be picked. */
  time: TimeParts | null;
}

export interface TimeColumn {
  unit: TimeColumnUnit;
  options: readonly TimeOption[];
  selected: number | null;
}

interface ColumnSettings {
  granularity: DateTimeFieldGranularity;
  hourCycle: 12 | 24;
  bounds: readonly DayBounds[];
}

export const wholeDay = [{ min: 0, max: 86_399 }] as const;

const secondsPerUnit = { hour: 3600, minute: 60, second: 1, dayPeriod: 43_200 };

function fromSecondOfDay(seconds: number): TimeParts {
  return {
    hour: Math.floor(seconds / 3600),
    minute: Math.floor((seconds % 3600) / 60),
    second: seconds % 60,
  };
}

/** Clamp within the option itself, so a pick of 9 can never jump to the next hour. */
function closestTime(
  target: number,
  span: DayBounds,
  bounds: readonly DayBounds[],
): TimeParts | null {
  let closest: number | undefined;
  for (const bound of bounds) {
    const min = Math.max(span.min, bound.min);
    const max = Math.min(span.max, bound.max);
    if (min > max) continue;
    const next = Math.min(max, Math.max(min, target));
    if (closest === undefined || Math.abs(next - target) < Math.abs(closest - target))
      closest = next;
  }
  return closest === undefined ? null : fromSecondOfDay(closest);
}

/**
 * Each option covers a whole hour, minute, second or day period. Keep the smaller parts of the
 * selected time where possible and snap to a representable instant otherwise.
 */
export function buildTimeColumns(value: TimeParts | null, settings: ColumnSettings): TimeColumn[] {
  const { granularity, hourCycle } = settings;
  const step = secondsPerUnit[granularity];
  const bounds = settings.bounds.map(({ min, max }) => ({
    min: Math.ceil(min / step) * step,
    max: Math.floor(max / step) * step,
  }));
  const { hour, minute, second } = value ?? { hour: 0, minute: 0, second: 0 };
  const seconds = Math.floor((hour * 3600 + minute * 60 + second) / step) * step;
  const column = (unit: TimeColumnUnit, count: number, start: number): TimeColumn => {
    const length = secondsPerUnit[unit];
    return {
      unit,
      selected: value ? Math.floor((seconds - start) / length) : null,
      options: Array.from({ length: count }, (_, id) => {
        const min = start + id * length;
        const time = closestTime(min + (seconds % length), { min, max: min + length - 1 }, bounds);
        return { id, time };
      }),
    };
  };
  const is12 = hourCycle === 12;
  const columns = [column('hour', is12 ? 12 : 24, is12 && hour >= 12 ? 43_200 : 0)];
  if (granularity !== 'hour') columns.push(column('minute', 60, hour * 3600));
  if (granularity === 'second') columns.push(column('second', 60, hour * 3600 + minute * 60));
  if (is12) columns.push(column('dayPeriod', 2, 0));
  return columns;
}

/** Step to the next enabled option, wrapping around the column. */
export function stepTimeOption(column: TimeColumn, direction: 1 | -1): number | null {
  const enabled = column.options.filter((entry) => entry.time).map((entry) => entry.id);
  const ids = direction === 1 ? enabled : enabled.reverse();
  const { selected } = column;
  if (selected === null) return ids[0] ?? null;
  const ahead = ids.find((id) => (direction === 1 ? id > selected : id < selected));
  return ahead ?? ids[0] ?? null;
}
