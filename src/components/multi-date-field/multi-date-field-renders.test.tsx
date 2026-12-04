import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as DateTimeFieldModule from '../date-time-field/date-time-field.js';
import { MultiDateField } from './multi-date-field.js';

const calendarRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('../date-time-field/date-time-field.js', async (importOriginal) => {
  const original = await importOriginal<typeof DateTimeFieldModule>();
  return {
    ...original,
    CalendarBody: (props: Parameters<typeof original.CalendarBody>[0]) => {
      calendarRenders.count += 1;
      return original.CalendarBody(props);
    },
  };
});

const onChange = () => {};
const value = ['2026-03-04', '2026-03-09'];

describe('MultiDateField render cost', () => {
  it('UIC-MULTI-DATE-FIELD-1.7 draws its calendar once for a parent render with the same props', async () => {
    const user = userEvent.setup();
    function Host() {
      const [, setTick] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setTick((tick) => tick + 1)}>
            Render again
          </button>
          <MultiDateField label="Days" value={value} onChange={onChange} />
        </>
      );
    }
    render(<Host />);
    expect(await screen.findAllByRole('grid')).not.toHaveLength(0);
    // The first click moves the page to pointer input, which some parts follow on their own.
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    calendarRenders.count = 0;
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    expect(calendarRenders.count).toBe(0);
  });
});
