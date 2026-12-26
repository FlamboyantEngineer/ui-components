import { describe, expect, it } from 'vitest';
import { changeEvent } from './calendar-event-change.js';
import { readEvents } from './calendar-layout.js';
import type { CalendarViewEvent } from './calendar-view.js';

const place = (event: CalendarViewEvent, zone = 'UTC') => {
  const [placed] = readEvents([event], zone);
  if (!placed) throw new Error('unreadable event');
  return placed;
};

const move = (days: number, minutes = 0) => ({
  gesture: 'move' as const,
  shift: { days, minutes },
});
const resize = (days: number, minutes = 0) => ({
  gesture: 'end' as const,
  shift: { days, minutes },
});
const start = (days: number, minutes = 0) => ({
  gesture: 'start' as const,
  shift: { days, minutes },
});

describe('calendar event change', () => {
  it('UIC-CALENDAR-VIEW-6.2 moves an all-day event whole and resizes its last day', () => {
    const trip = place({ id: 'trip', title: 'Trip', start: '2026-03-30', end: '2026-04-02' });
    expect(changeEvent(trip, move(3), 'UTC')).toMatchObject({
      start: '2026-04-02',
      end: '2026-04-05',
    });
    expect(changeEvent(trip, resize(-1), 'UTC')).toMatchObject({ end: '2026-04-01' });
    // A resize never ends it before its first day.
    expect(changeEvent(trip, resize(-9), 'UTC')).toMatchObject({ end: '2026-03-30' });
    const release = place({ id: 'release', title: 'Release', start: '2026-03-20' });
    expect(changeEvent(release, move(-1), 'UTC')).toEqual({
      id: 'release',
      title: 'Release',
      start: '2026-03-19',
    });
    expect(changeEvent(release, move(0), 'UTC')).toBeNull();
    expect(changeEvent(release, resize(-1), 'UTC')).toBeNull();
  });

  it('UIC-CALENDAR-VIEW-6.2 moves a timed event on the wall clock, keeping its length', () => {
    const call = place({
      id: 1,
      title: 'Call',
      start: '2026-03-18T16:00',
      end: '2026-03-18T16:30',
    });
    expect(changeEvent(call, move(1, -45), 'UTC')).toMatchObject({
      start: '2026-03-19T15:15',
      end: '2026-03-19T15:45',
    });
    expect(changeEvent(call, resize(0, 60), 'UTC')).toMatchObject({ end: '2026-03-18T17:30' });
    // A resize leaves at least 15 minutes.
    expect(changeEvent(call, resize(0, -60), 'UTC')).toMatchObject({ end: '2026-03-18T16:15' });
    const open = place({ id: 2, title: 'Open', start: '2026-03-18T23:30' });
    expect(changeEvent(open, move(0, 60), 'UTC')).toEqual({
      id: 2,
      title: 'Open',
      start: '2026-03-19T00:30',
    });
  });

  it.each(['', '+00:00', '+00:00[UTC]'])(
    'UIC-CALENDAR-VIEW-6.2 preserves the length and precision of a sub-minute event with suffix %s',
    (suffix) => {
      const event = place({
        id: 'precise',
        title: 'Signal',
        start: '2026-03-18T12:00:30.125' + suffix,
        end: '2026-03-18T12:00:40.750' + suffix,
      });
      expect(changeEvent(event, move(0, 15), 'UTC')).toMatchObject({
        start: '2026-03-18T12:15:30.125' + suffix,
        end: '2026-03-18T12:15:40.75' + suffix,
      });
    },
  );

  it('UIC-CALENDAR-VIEW-6.2 keeps the wall-clock start across a change of the clocks', () => {
    const zone = 'America/New_York';
    const standup = place(
      { id: 's', title: 'Standup', start: '2026-10-31T09:00', end: '2026-10-31T09:30' },
      zone,
    );
    expect(changeEvent(standup, move(2), zone)).toMatchObject({
      start: '2026-11-02T09:00',
      end: '2026-11-02T09:30',
    });
    // Eight wall-clock hours across the night the clocks go back last nine: moved, it keeps nine.
    const shift = place(
      { id: 'n', title: 'Night shift', start: '2026-10-31T22:00', end: '2026-11-01T06:00' },
      zone,
    );
    expect(changeEvent(shift, move(1), zone)).toMatchObject({
      start: '2026-11-01T22:00',
      end: '2026-11-02T07:00',
    });
    // A start with an offset or Z comes back with an offset alone, which Date reads.
    const anchored = place({ id: 'a', title: 'Audit', start: '2026-03-07T10:00:00-05:00' }, zone);
    const moved = changeEvent(anchored, move(1), zone)?.start;
    expect(moved).toBe('2026-03-08T10:00:00-04:00');
    expect(Number.isNaN(Date.parse(moved ?? ''))).toBe(false);
    const utc = place({ id: 'u', title: 'Sync', start: '2026-05-04T14:00:00Z' }, zone);
    expect(changeEvent(utc, move(1), zone)?.start).toBe('2026-05-05T10:00:00-04:00');
    // A start that names its zone keeps the name.
    const named = place(
      { id: 'z', title: 'Review', start: '2026-03-07T10:00:00-05:00[America/New_York]' },
      zone,
    );
    expect(changeEvent(named, move(1), zone)?.start).toBe(
      '2026-03-08T10:00:00-04:00[America/New_York]',
    );
  });

  it.each([
    ['America/New_York', '2026-11-01', '-04:00'],
    ['America/New_York', '2026-11-01', '-05:00'],
    ['Australia/Lord_Howe', '2026-04-05', '+10:30'],
  ])(
    'UIC-CALENDAR-VIEW-6.2 stays on the same pass of a repeated hour in %s at %s%s',
    (zone, day, offset) => {
      const before = day + 'T01:30:00' + offset;
      const after = day + 'T01:45:00' + offset;
      const event = place({ id: 'check', title: 'Check', start: before }, zone);
      expect(changeEvent(event, move(0, 15), zone)?.start).toBe(after);
    },
  );

  it.each([
    ['America/New_York', '2026-11-01', '00:30', '01:15', 60, '01:30', '01:15:00-05:00'],
    ['America/New_York', '2026-11-01', '02:30', '03:00', -45, '01:45:00-05:00', '02:15'],
    ['Australia/Lord_Howe', '2026-04-05', '00:45', '01:15', 60, '01:45', '01:45:00+10:30'],
  ] as const)(
    'UIC-CALENDAR-VIEW-6.2 preserves elapsed length moving floating %s %s %s–%s by %i minutes',
    (zone, day, begins, ends, minutes, movedStart, movedEnd) => {
      const event = place(
        { id: 'x', title: 'Rounds', start: day + 'T' + begins, end: day + 'T' + ends },
        zone,
      );
      const moved = changeEvent(event, move(0, minutes), zone);
      if (!moved) throw new Error('The move did not change the event');
      expect(moved).toMatchObject({ start: day + 'T' + movedStart, end: day + 'T' + movedEnd });
      const shown = place(moved, zone);
      expect(shown.end - shown.start).toBe(event.end - event.start);
    },
  );

  it('UIC-CALENDAR-VIEW-6.2 keeps the original date text when a timed move lands at the same instant', () => {
    const zone = 'America/New_York';
    // A day on and a day's minutes back is the time it already has.
    const same = place({ id: 'check', title: 'Check', start: '2026-03-08T07:15Z' }, zone);
    expect(
      changeEvent(same, { gesture: 'move', shift: { days: 1, minutes: -1440 } }, zone),
    ).toBeNull();
    const last = place({ id: 'last', title: 'Last', start: '9999-12-31T12:00Z' });
    expect(changeEvent(last, move(1), 'UTC')).toBeNull();
  });

  it.each([
    ['America/New_York', '2026-03-08T03:00', ['01:45', '01:30']],
    ['Europe/Lisbon', '2026-03-29T02:00', ['00:45', '00:30']],
    ['Australia/Lord_Howe', '2026-10-04T02:30', ['01:45', '01:30']],
  ])(
    'UIC-CALENDAR-VIEW-6.2 moves an event earlier past the hour the clocks skip in %s',
    (zone, at, times) => {
      for (const gesture of ['move', 'start'] as const) {
        let event: CalendarViewEvent = { id: 'check', title: 'Check', start: at };
        const seen = times.map(() => {
          const next = changeEvent(
            place(event, zone),
            { gesture, shift: { days: 0, minutes: -15 } },
            zone,
          );
          if (!next) throw new Error('nothing moved');
          event = next;
          return next.start.slice(11, 16);
        });
        expect(seen).toEqual(times);
      }
    },
  );

  it('UIC-CALENDAR-VIEW-6.2 resolves a skipped time in the direction of the move', () => {
    const zone = 'America/New_York';
    const next = place({ id: 'check', title: 'Check', start: '2026-03-09T02:30' }, zone);
    expect(changeEvent(next, move(-1), zone)).toMatchObject({ start: '2026-03-08T01:30' });
    const before = place({ id: 'check', title: 'Check', start: '2026-03-07T02:30' }, zone);
    expect(changeEvent(before, move(1), zone)).toMatchObject({ start: '2026-03-08T03:30' });
  });

  it('UIC-CALENDAR-VIEW-6.2 reports no change when resizing cannot move the boundary', () => {
    const day = place({ id: 'check', title: 'Check', start: '2026-03-18' });
    expect(changeEvent(day, start(1), 'UTC')).toBeNull();
    const timed = place({
      id: 'call',
      title: 'Call',
      start: '2026-03-18T12:00Z',
      end: '2026-03-18T12:15Z',
    });
    expect(changeEvent(timed, start(0, 15), 'UTC')).toBeNull();
    expect(changeEvent(timed, resize(0, -15), 'UTC')).toBeNull();
  });

  it('UIC-CALENDAR-VIEW-6.2 moves a start alone, never past the end', () => {
    const trip = place({ id: 'trip', title: 'Trip', start: '2026-03-30', end: '2026-04-02' });
    expect(changeEvent(trip, start(-2), 'UTC')).toMatchObject({
      start: '2026-03-28',
      end: '2026-04-02',
    });
    expect(changeEvent(trip, start(9), 'UTC')).toMatchObject({
      start: '2026-04-02',
      end: '2026-04-02',
    });
    // An event without an end is given its own when its start moves earlier.
    const release = place({ id: 'release', title: 'Release', start: '2026-03-20' });
    expect(changeEvent(release, start(-1), 'UTC')).toMatchObject({
      start: '2026-03-19',
      end: '2026-03-20',
    });
    const call = place({
      id: 1,
      title: 'Call',
      start: '2026-03-18T16:00',
      end: '2026-03-18T17:00',
    });
    expect(changeEvent(call, start(0, -30), 'UTC')).toMatchObject({
      start: '2026-03-18T15:30',
      end: '2026-03-18T17:00',
    });
    // It leaves at least 15 minutes.
    expect(changeEvent(call, start(0, 120), 'UTC')).toMatchObject({ start: '2026-03-18T16:45' });
    const open = place({ id: 2, title: 'Open', start: '2026-03-18T09:00' });
    expect(changeEvent(open, start(0, 15), 'UTC')).toEqual({
      id: 2,
      title: 'Open',
      start: '2026-03-18T09:15',
      end: '2026-03-18T10:00',
    });
  });
});
