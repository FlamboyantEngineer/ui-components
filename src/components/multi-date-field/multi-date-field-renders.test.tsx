import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { MultiDateField } from './multi-date-field.js';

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
    const mounting = await countCommits(async () => {
      render(<Host />);
      expect(await screen.findAllByRole('grid')).not.toHaveLength(0);
    });
    expect(mounting.mounted.CalendarBody).toBeGreaterThan(0);
    // The first click moves the page to pointer input, which some parts follow on their own.
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    const counts = await countCommits(() =>
      user.click(screen.getByRole('button', { name: 'Render again' })),
    );
    expect(counts.drawn).toMatchObject({ Host: 1 });
    expect(counts.drawn.CalendarBody).toBeUndefined();
  });
});
