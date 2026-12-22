import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarView } from '../components/calendar-view/calendar-view.js';
import { useToday } from './clock.js';
import { UiProvider } from './provider.js';

function Today() {
  return <output>{useToday()}</output>;
}

function sleepOvernight() {
  act(() => {
    vi.advanceTimersByTime(12 * 3_600_000);
  });
}

const readCurrentDays = () =>
  screen
    .getAllByRole('gridcell')
    .filter((cell) => cell.getAttribute('aria-current') === 'date')
    .map((cell) => cell.getAttribute('data-date'));

describe('today on a page left open', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-03-31T23:59:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('UIC-PROVIDER-8.1 moves on at midnight in the time zone', () => {
    render(
      <UiProvider timeZone="Asia/Tokyo">
        <Today />
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('2026-04-01');
    sleepOvernight();
    expect(screen.getByRole('status')).toHaveTextContent('2026-04-01');
    sleepOvernight();
    expect(screen.getByRole('status')).toHaveTextContent('2026-04-02');
  });

  it('UIC-CALENDAR-VIEW-1.4 marks the new day and keeps showing the month it opened on', () => {
    render(
      <UiProvider locale="en-US" timeZone="UTC">
        <CalendarView aria-label="Plan" events={[]} />
      </UiProvider>,
    );
    expect(readCurrentDays()).toEqual(['2026-03-31']);
    sleepOvernight();
    expect(readCurrentDays()).toEqual(['2026-04-01']);
    expect(screen.getByRole('grid', { name: /March 2026/ })).toBeInTheDocument();
  });
});
