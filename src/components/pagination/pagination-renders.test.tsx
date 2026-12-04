import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Pagination } from './pagination.js';

const onPageChange = () => {};

describe('Pagination render cost', () => {
  it('UIC-PAGINATION-1.7 renders nothing for a parent render with the same props', async () => {
    const user = userEvent.setup();
    function Host() {
      const [, setTick] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setTick((tick) => tick + 1)}>
            Render again
          </button>
          <Pagination pageCount={20} page={4} onPageChange={onPageChange} />
        </>
      );
    }
    render(<Host />);
    // The first click moves the page to pointer input, which some parts follow on their own.
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    const counts = await countCommits(() =>
      user.click(screen.getByRole('button', { name: 'Render again' })),
    );
    expect(counts.drawn).toMatchObject({ Host: 1 });
    expect(counts.drawn.Button).toBeUndefined();
  });
});
