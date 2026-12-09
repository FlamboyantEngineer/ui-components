import { describe, expect, it } from 'vitest';
import { parseIsoDateTime } from '../primitives/index.js';
import { readTimeInstant } from './read-time-instant.js';

describe('readTimeInstant', () => {
  it('UIC-CHART-6.1 UIC-SCALES-2.4 reads local dates and wall times through daylight saving', () => {
    const zone = 'America/New_York';
    const start = readTimeInstant('2026-03-08', zone);
    const end = readTimeInstant('2026-03-09', zone);
    expect(start).toBe(Date.parse('2026-03-08T05:00:00Z'));
    expect(end - start).toBe(23 * 60 * 60 * 1000);
    expect(readTimeInstant('2026-03-08T12:30:00', zone)).toBe(Date.parse('2026-03-08T16:30:00Z'));
  });

  it('UIC-CHART-6.1 UIC-SCALES-2.4 preserves explicit offsets and milliseconds and rejects invalid dates', () => {
    expect(readTimeInstant('2026-03-08T12:30:00.123+09:00', 'America/New_York')).toBe(
      Date.parse('2026-03-08T03:30:00.123Z'),
    );
    expect(readTimeInstant('2026-02-30', 'UTC')).toBeNaN();
    expect(readTimeInstant('not a date', 'UTC')).toBeNaN();
  });

  it('UIC-CHART-6.1 UIC-SCALES-2.1 reads a date-time with Z or an offset as the zone conversion does', () => {
    const zone = 'America/New_York';
    const throughZone = (text: string) => {
      const value = parseIsoDateTime(text, zone);
      return value && 'timeZone' in value ? value.toDate().getTime() : Number.NaN;
    };
    const texts = [
      '2026-03-08T12:30Z',
      '2026-03-08T12:30:00.123456789Z',
      '2026-03-08T12:30:00.1-00:00',
      '2026-03-08T12:30:00+14:00',
      '2024-02-29T00:00Z',
      '2026-02-29T00:00Z',
      '2026-01-00T12:30:00Z',
      '2026-13-08T12:30:00Z',
      '2026-03-08T24:00Z',
      '2026-03-08T23:59:60Z',
      '0099-03-08T12:30:00Z',
      '9999-12-31T23:59:59.999Z',
    ];
    expect(texts.map((text) => readTimeInstant(text, zone))).toEqual(texts.map(throughZone));
    expect(readTimeInstant('2026-03-08T12:30Z', zone)).toBe(Date.parse('2026-03-08T12:30:00Z'));
  });
});
