import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openCalendar } from '../../../test/calendar-fixtures.js';
import { htmlElement } from '../../../test/elements.js';
import { UiProvider } from '../../core/provider.js';
import { MultiDateField } from '../multi-date-field/multi-date-field.js';
import { DateTimeField } from './date-time-field.js';

const marked = () =>
  [...document.querySelectorAll('[data-today]')].map((day) => day.getAttribute('aria-label'));

describe('today in the calendars of the date fields', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-10T10:30:00Z'));
  });

  it.each([
    ['en-US', 'Today, Monday, March 9, 2026', 'Tuesday, March 10, 2026'],
    // The provider's word for today, before React Aria's own name of the day.
    ['fr-FR', 'Today, lundi 9 mars 2026', 'mardi 10 mars 2026'],
  ])(
    "UIC-DATE-TIME-FIELD-2.2 marks and names the provider's today in %s, not the device's",
    async (locale, today, deviceDay) => {
      const user = userEvent.setup();
      const onCommit = vi.fn();
      render(
        <UiProvider locale={locale} timeZone="Pacific/Pago_Pago">
          <DateTimeField label="Due" onCommit={onCommit} />
        </UiProvider>,
      );
      const dialog = await openCalendar(user);
      expect(marked()).toEqual([today]);
      expect(within(dialog).getByRole('button', { name: deviceDay })).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Today' }));
      expect(onCommit).toHaveBeenLastCalledWith('2026-03-09');
    },
  );

  it("UIC-MULTI-DATE-FIELD-1.1 marks the provider's today in an inline calendar", () => {
    render(
      <UiProvider locale="en-US" timeZone="Pacific/Pago_Pago">
        <MultiDateField label="Days" defaultValue={['2026-03-10']} />
      </UiProvider>,
    );
    expect(marked()).toEqual(['Today, Monday, March 9, 2026']);
    expect(
      screen.getByRole('button', { name: 'Tuesday, March 10, 2026 selected' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['date', '2027-07-01'],
    ['date-time', '2027-07-01T00:00'],
    ['date-range', '2027-07-01'],
  ] as const)(
    "UIC-DATE-TIME-FIELD-2.2 opens an empty %s field on the provider's today and types from it",
    async (mode, typed) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      const { container } = render(
        <UiProvider locale="en-US" timeZone="UTC" getNow={() => new Date('2027-07-01T12:00:00Z')}>
          <DateTimeField label="Due" mode={mode} hourCycle={24} onChange={onChange} />
        </UiProvider>,
      );
      const dialog = await openCalendar(user);
      expect(within(dialog).getByRole('button', { name: /^Today, .*July 1, 2027/ })).toHaveFocus();
      await user.keyboard('{Escape}');
      for (const input of container.querySelectorAll('.ui-date-time-field__input')) {
        for (const part of input.querySelectorAll('[role="spinbutton"]')) {
          act(() => htmlElement(part).focus());
          await user.keyboard('{ArrowUp}');
        }
      }
      expect(onChange).toHaveBeenLastCalledWith(
        mode === 'date-range' ? { start: typed, end: typed } : typed,
      );
    },
  );
});
