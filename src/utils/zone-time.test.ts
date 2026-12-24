import { describe, expect, it } from 'vitest';
import { findOffsetChange } from './zone-time.js';

describe('findOffsetChange', () => {
  it.each([
    ['a spring gap', 'America/New_York', '2026-03-08', '2026-03-08T07:00:00.000Z'],
    ['a repeated hour', 'America/New_York', '2026-11-01', '2026-11-01T06:00:00.000Z'],
    ['a half hour change', 'Australia/Lord_Howe', '2026-10-03', '2026-10-03T15:30:00.000Z'],
  ])('finds the first moment of %s', (_, zone, day, change) => {
    const start = Date.parse(day);
    expect(new Date(findOffsetChange(start, start + 86_400_000, zone)).toISOString()).toBe(change);
  });
});
