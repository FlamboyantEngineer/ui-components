import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { getLocaleCalendar, getMonthDays, isSameMonth, shiftPeriod } from './calendar-days.js';
import { CalendarView } from './calendar-view.js';

const getNow = () => new Date('2026-03-18T10:00:00Z');

/** The days a month view shows as days of its own month. */
function daysInMonth() {
  return Array.from(document.querySelectorAll('[role="gridcell"][data-date]'))
    .filter((cell) => cell.getAttribute('data-outside-month') !== 'true')
    .map((cell) => cell.getAttribute('data-date'));
}

describe('CalendarView in calendars whose months are not the Gregorian ones', () => {
  it('UIC-CALENDAR-VIEW-1.5 counts the days of a Persian month', () => {
    const persian = getLocaleCalendar('fa-IR');
    const esfand = getMonthDays('2026-03-18', persian);
    expect([esfand[0], esfand.at(-1), esfand.length]).toEqual(['2026-02-20', '2026-03-20', 29]);
    expect(isSameMonth('2026-03-20', '2026-03-21', persian)).toBe(false);
    expect(shiftPeriod('2026-03-18', { period: 'month', step: 1 }, persian)).toBe('2026-04-16');
  });

  it('UIC-CALENDAR-VIEW-1.5 lays out the month the title names in fa-IR', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="fa-IR">
        <CalendarView events={[]} timeZone="UTC" getNow={getNow} defaultDate="2026-03-18" />
      </UiProvider>,
    );
    expect(screen.getByRole('grid')).toHaveAccessibleName(/اسفند/);
    const esfand = daysInMonth();
    expect([esfand[0], esfand.at(-1), esfand.length]).toEqual(['2026-02-20', '2026-03-20', 29]);
    const cell = document.querySelector('[role="gridcell"][data-date="2026-02-20"]');
    expect(cell).toHaveAccessibleName(/^۱ اسفند|اسفند/);
    const next = document.querySelector<HTMLElement>('.ui-calendar-view__next');
    expect(next).not.toBeNull();
    if (next) await user.click(next);
    expect(daysInMonth()[0]).toBe('2026-03-21');
  });

  it('UIC-CALENDAR-VIEW-1.5 keeps Gregorian months in Thai, whose months are Gregorian', () => {
    expect(getMonthDays('2026-03-18', getLocaleCalendar('th-TH'))[0]).toBe('2026-03-01');
  });

  it('UIC-CALENDAR-VIEW-1.5 shows a whole month when a Japanese era begins inside it', () => {
    render(
      <UiProvider locale="ja-JP-u-ca-japanese">
        <CalendarView events={[]} timeZone="UTC" getNow={getNow} defaultDate="1989-01-10" />
      </UiProvider>,
    );
    const january = daysInMonth();
    expect([january[0], january.at(-1), january.length]).toEqual(['1989-01-01', '1989-01-31', 31]);
    // The years stay the locale's own.
    expect(screen.getByRole('grid')).toHaveAccessibleName(/平成/);
  });
});
