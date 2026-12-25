import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import {
  DateTimeField,
  type DateTimeFieldMode,
  type DateTimeFieldProps,
} from './date-time-field.js';

/** Every text the host was handed holds a four-digit year from 0001 to 9999. */
function expectFourDigitYears(calls: readonly unknown[][]) {
  for (const [value] of calls) {
    const texts = typeof value === 'string' ? [value] : Object.values(value ?? {});
    for (const text of texts) expect(String(text)).toMatch(/^(?!0000)\d{4}-/);
  }
}

function segment(name: RegExp, index = 0) {
  const all = screen.getAllByRole('spinbutton', { name });
  const found = all[index];
  if (!found) throw new Error(`No segment ${String(name)} at ${index}`);
  return found;
}

/** Draws a field in the Thai locale, whose years are Buddhist: 2570 is 2027. */
function renderBuddhist<M extends DateTimeFieldMode = 'date'>(
  props: Omit<DateTimeFieldProps<M>, 'label' | 'onChange' | 'onCommit'>,
) {
  const onChange = vi.fn();
  const onCommit = vi.fn();
  const field = <DateTimeField label="Due" {...props} onChange={onChange} onCommit={onCommit} />;
  render(<UiProvider locale="th-TH">{field}</UiProvider>);
  return { user: userEvent.setup(), onChange, onCommit };
}

describe('DateTimeField in calendars whose early years fall before 1 AD', () => {
  it('UIC-DATE-TIME-FIELD-1.3 keeps the day and month while a Buddhist year is typed', async () => {
    const { user, onChange, onCommit } = renderBuddhist({ defaultValue: '2026-04-13' });
    act(() => segment(/^year|ปี/).focus());
    await user.keyboard('2570');
    expect(segment(/^day|วัน/)).toHaveTextContent('13');
    expect(segment(/^month|เดือน/)).toHaveTextContent('4');
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('2027-04-13');
    expectFourDigitYears(onChange.mock.calls);
  });

  it('UIC-DATE-TIME-FIELD-1.3 types a whole Buddhist date from empty', async () => {
    const { user, onChange, onCommit } = renderBuddhist({});
    act(() => segment(/^day|วัน/).focus());
    await user.keyboard('13042570{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('2027-04-13');
    expectFourDigitYears(onChange.mock.calls);
  });

  it('UIC-DATE-TIME-FIELD-1.3 types a Buddhist date and time', async () => {
    const { user, onChange, onCommit } = renderBuddhist({
      mode: 'date-time',
      defaultValue: '2026-04-13T09:30',
    });
    act(() => segment(/^year|ปี/).focus());
    await user.keyboard('2570{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('2027-04-13T09:30');
    expectFourDigitYears(onChange.mock.calls);
  });

  it('UIC-DATE-TIME-FIELD-1.3 types a Buddhist year into a range end', async () => {
    const { user, onChange, onCommit } = renderBuddhist({
      mode: 'date-range',
      defaultValue: { start: '2026-04-13', end: '2026-04-20' },
    });
    act(() => segment(/year|ปี/, 1).focus());
    await user.keyboard('2570{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith({ start: '2026-04-13', end: '2027-04-20' });
    expectFourDigitYears(onChange.mock.calls);
  });
});

describe('DateTimeField in a locale that names its digits', () => {
  it.each([
    ['ar-SA-u-nu-latn', '٢٥', '25'],
    ['fa-IR-u-nu-latn', '۲۵', '25'],
    ['hi-IN-u-nu-deva', '25', '२५'],
  ])(
    'UIC-DATE-TIME-FIELD-1.3 reads the digits of another script in %s',
    async (locale, typed, shown) => {
      const user = userEvent.setup();
      render(
        <UiProvider locale={locale}>
          <DateTimeField label="Due" />
        </UiProvider>,
      );
      const day = document.querySelector<HTMLElement>('[data-type="day"]');
      act(() => day?.focus());
      await user.keyboard(typed);
      expect(day).toHaveTextContent(shown);
    },
  );
});
