import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits, totalDrawn } from '../../../test/render-counts.js';
import { UiProvider } from '../../core/provider.js';
import { CalendarView, type CalendarViewEvent, type CalendarViewMode } from './calendar-view.js';

const getNow = () => new Date('2026-03-18T10:00:00Z');

/** `count` events spread over March 2026, some over several days, some at a time of day. */
function makeEvents(count: number): CalendarViewEvent[] {
  return Array.from({ length: count }, (_, index) => {
    const day = String((index % 28) + 1).padStart(2, '0');
    const hour = String(8 + (index % 10)).padStart(2, '0');
    return index % 3 === 0
      ? { id: `e${index}`, title: `Event ${index}`, start: `2026-03-${day}` }
      : {
          id: `e${index}`,
          title: `Event ${index}`,
          start: `2026-03-${day}T${hour}:00:00Z`,
          end: `2026-03-${day}T${hour}:45:00Z`,
        };
  });
}

function Host({ view, initial }: { view: CalendarViewMode; initial: CalendarViewEvent[] }) {
  const [events, setEvents] = useState(initial);
  const [date, setDate] = useState('2026-03-18');
  const [, setTick] = useState(0);
  return (
    <UiProvider locale="en-US">
      <button type="button" onClick={() => setTick((tick) => tick + 1)}>
        Render again
      </button>
      <button
        type="button"
        onClick={() =>
          setEvents((current) =>
            current.map((event, index) => (index === 17 ? { ...event, title: 'Renamed' } : event)),
          )
        }
      >
        Rename one
      </button>
      <CalendarView
        events={events}
        view={view}
        onViewChange={() => {}}
        date={date}
        onDateChange={(next) => setDate(next)}
        timeZone="UTC"
        getNow={getNow}
        onEventAction={() => {}}
        maxEvents={4}
      />
    </UiProvider>
  );
}

async function measure(view: CalendarViewMode, count: number) {
  const user = userEvent.setup();
  render(<Host view={view} initial={makeEvents(count)} />);
  // The first click moves the page to pointer input, which some parts follow on their own.
  await user.click(screen.getByRole('button', { name: 'Render again' }));
  await user.click(screen.getByRole('gridcell', { name: /^Wednesday, March 18, 2026/ }));
  const arrow = await countCommits(() => user.keyboard('{ArrowRight}'));
  const parent = await countCommits(() =>
    user.click(screen.getByRole('button', { name: 'Render again' })),
  );
  const changed = await countCommits(() =>
    user.click(screen.getByRole('button', { name: 'Rename one' })),
  );
  return { arrow, parent, changed };
}

describe('CalendarView render cost', () => {
  it('UIC-CALENDAR-VIEW-2.6 draws again only the days a key, a parent render or an event change touch in a month', async () => {
    // 100 events in the month drew about 1,000 components for each of these before.
    const { arrow, parent, changed } = await measure('month', 100);
    expect(screen.getByRole('gridcell', { name: /^Thursday, March 19, 2026/ })).toHaveAttribute(
      'tabindex',
      '0',
    );
    expect(arrow.drawn).toMatchObject({ MonthWeek: 1, MonthDay: 2 });
    expect(totalDrawn(arrow)).toBeLessThan(200);
    expect(parent.drawn.MonthWeek).toBeUndefined();
    expect(parent.drawn.CalendarEventButton).toBeUndefined();
    expect(changed.drawn).toMatchObject({ MonthWeek: 5, MonthDay: 1 });
    expect(changed.drawn.CalendarEventButton).toBeLessThanOrEqual(3);
    expect(screen.getByRole('button', { name: /^Renamed,/ })).toBeInTheDocument();
  });

  it('UIC-CALENDAR-VIEW-2.6 draws again only the days a parent render or an event change touch in a week', async () => {
    // 1,000 events (about 250 in the week) drew about 1,900 components for each of these before.
    const { parent, changed } = await measure('week', 1000);
    expect(parent.drawn.WeekDay).toBeUndefined();
    expect(parent.drawn.CalendarEventButton).toBeUndefined();
    expect(totalDrawn(parent)).toBeLessThan(150);
    expect(changed.drawn.WeekDay).toBe(1);
    expect(changed.drawn.CalendarEventButton).toBe(1);
    expect(screen.getByRole('button', { name: /^Renamed,/ })).toBeInTheDocument();
    // Mounting 1,000 events is slow on a CI runner; the counts are what is held.
  }, 30_000);
});
