import { act } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderInLocale } from '../../../test/date-field-fixtures.js';
import { htmlElement } from '../../../test/elements.js';
import { DateTimeField } from './date-time-field.js';

const newYork = 'America/New_York';
const berlin = 'Europe/Berlin';

/** A segment by the part it edits, in the field's first or second run of segments. */
function focusSegment(type: string, index = 0) {
  const part = htmlElement(document.querySelectorAll(`[data-type="${type}"]`)[index]);
  act(() => part.focus());
  return part;
}

function renderZoned(timeZone: string, defaultValue: string) {
  const onChange = vi.fn();
  const onCommit = vi.fn();
  renderInLocale(
    <DateTimeField
      label="Call"
      mode="date-time"
      valueKind="zoned"
      timeZone={timeZone}
      defaultValue={defaultValue}
      onChange={onChange}
      onCommit={onCommit}
    />,
  );
  return { onChange, onCommit };
}

describe('Date time field segment keys', () => {
  it.each([
    [newYork, '2026-10-15T14:00:00-04:00', 'month', '{ArrowUp}', '2026-11-15T14:00:00-05:00'],
    [newYork, '2026-02-15T14:00:00-05:00', 'month', '{ArrowUp}', '2026-03-15T14:00:00-04:00'],
    [berlin, '2026-03-15T14:00:00+01:00', 'month', '{ArrowUp}', '2026-04-15T14:00:00+02:00'],
    [berlin, '2026-10-15T14:00:00+02:00', 'month', '{ArrowUp}', '2026-11-15T14:00:00+01:00'],
    [berlin, '2026-06-15T14:00:00+02:00', 'month', '{ArrowUp}', '2026-07-15T14:00:00+02:00'],
    [newYork, '2026-01-15T14:00:00-05:00', 'month', '{ArrowDown}', '2026-12-15T14:00:00-05:00'],
    [newYork, '2026-09-15T14:00:00-04:00', 'month', '{PageUp}', '2026-11-15T14:00:00-05:00'],
    [newYork, '2026-11-01T00:30:00-04:00', 'day', '{ArrowUp}', '2026-11-02T00:30:00-05:00'],
    [newYork, '2026-11-03T14:00:00-05:00', 'day', '{PageDown}', '2026-11-27T14:00:00-05:00'],
    [newYork, '2026-03-07T14:00:00-05:00', 'day', '{ArrowUp}', '2026-03-08T14:00:00-04:00'],
    [newYork, '2026-11-01T00:30:00-04:00', 'dayPeriod', '{ArrowUp}', '2026-11-01T12:30:00-05:00'],
    // The clocks go back on 1 November in 2026 and on 7 November in 2027.
    [newYork, '2026-11-05T14:00:00-05:00', 'year', '{ArrowUp}', '2027-11-05T14:00:00-04:00'],
  ])(
    'UIC-DATE-TIME-FIELD-4.2 in %s steps %s by its %s with %s to %s',
    async (zone, from, type, key, to) => {
      const user = userEvent.setup();
      const { onChange, onCommit } = renderZoned(zone, `${from}[${zone}]`);
      focusSegment(type);
      await user.keyboard(key);
      expect(onChange.mock.calls).toEqual([[`${to}[${zone}]`]]);
      await user.keyboard('{Enter}');
      expect(onCommit).toHaveBeenLastCalledWith(`${to}[${zone}]`);
    },
  );

  it("UIC-DATE-TIME-FIELD-4.3 keeps the time of a range's end stepped across a clock change", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const start = '2026-10-20T14:00:00+02:00[Europe/Berlin]';
    renderInLocale(
      <DateTimeField
        label="Slot"
        mode="date-time-range"
        valueKind="zoned"
        timeZone={berlin}
        defaultValue={{ start, end: '2026-10-24T14:00:00+02:00[Europe/Berlin]' }}
        onCommit={onCommit}
      />,
    );
    focusSegment('day', 1);
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith({
      start,
      end: '2026-10-25T14:00:00+01:00[Europe/Berlin]',
    });
  });

  it('UIC-DATE-TIME-FIELD-1.3 UIC-DATE-TIME-FIELD-4.2 finishes a skipped time on Enter as leaving does', async () => {
    const user = userEvent.setup();
    const { onCommit } = renderZoned(newYork, '2026-03-07T02:30:00-05:00[America/New_York]');
    focusSegment('day');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onCommit.mock.calls).toEqual([['2026-03-08T03:30:00-04:00[America/New_York]']]);
    expect(document.querySelector('[data-type="hour"]')).toHaveTextContent('3');
  });
});
