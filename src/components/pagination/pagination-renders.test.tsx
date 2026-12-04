import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as ButtonModule from '../button/button.js';
import { Pagination } from './pagination.js';

const buttonRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('../button/button.js', async (importOriginal) => {
  const original = await importOriginal<typeof ButtonModule>();
  return {
    ...original,
    Button: (props: Parameters<typeof original.Button>[0]) => {
      buttonRenders.count += 1;
      return original.Button(props);
    },
  };
});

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
    buttonRenders.count = 0;
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    expect(buttonRenders.count).toBe(0);
  });
});
