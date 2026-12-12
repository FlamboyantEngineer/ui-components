import { describe, expect, it } from 'vitest';
import { fromDate, parseIsoDateTime, toCalendarDate } from '../../primitives/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { DateBounds } from './date-values.js';
import { buildTimeColumns } from './time-columns-model.js';
import { resolveTimeDay } from './time-day.js';

function choices(value: string, timeZone: string, limits: DateBounds = {}) {
  const date = requireDefined(parseIsoDateTime(value, timeZone));
  const day = resolveTimeDay(
    {
      midnight: toCalendarDate(date).toDate('UTC'),
      offset: 'offset' in date ? date.offset : undefined,
    },
    limits,
    { timeZone },
  );
  const [hours, minutes, seconds] = buildTimeColumns(date, {
    bounds: day.bounds,
    hourCycle: 24,
    granularity: 'second',
  });
  const minute = (id: number) => {
    const time = minutes?.options[id]?.time;
    return time ? fromDate(requireDefined(day.instantAt(time)), timeZone).toString() : null;
  };
  return { hours, minute, seconds };
}

describe('Daylight saving time choices', () => {
  it('UIC-DATE-TIME-FIELD-4.6 keeps the first occurrence while its clock repeats under a later maximum', () => {
    const { hours, minute } = choices('2026-11-01T05:15Z', 'America/New_York', {
      maxValue: '2026-11-01T06:10Z',
    });
    expect(minute(55)).toBe('2026-11-01T01:55:00-04:00[America/New_York]');
    expect(hours?.options[2]?.time).toBeNull();
  });

  it('UIC-DATE-TIME-FIELD-4.6 handles a partial repeated hour without enabling earlier minutes', () => {
    const { minute } = choices('2026-04-04T15:15Z', 'Australia/Lord_Howe', {
      minValue: '2026-04-04T14:55Z',
    });
    expect(minute(29)).toBeNull();
    expect(minute(30)).toBe('2026-04-05T01:30:00+10:30[Australia/Lord_Howe]');
  });

  it('UIC-DATE-TIME-FIELD-4.6 skips missing times and respects fractional seconds at both ends', () => {
    const { hours, seconds } = choices('2026-03-08T07:00:02Z', 'America/New_York', {
      minValue: '2026-03-08T07:00:01.500Z',
      maxValue: '2026-03-08T07:00:02.001Z',
    });
    expect(hours?.options[3]?.time).toEqual({ hour: 3, minute: 0, second: 2 });
    expect(seconds?.options[1]?.time).toBeNull();
    expect(seconds?.options[3]?.time).toBeNull();
    const spring = choices('2026-03-08T06:00Z', 'America/New_York');
    expect(spring.hours?.options[2]?.time).toBeNull();
    expect(spring.hours?.options[3]?.time).toEqual({ hour: 3, minute: 0, second: 0 });
  });
});
