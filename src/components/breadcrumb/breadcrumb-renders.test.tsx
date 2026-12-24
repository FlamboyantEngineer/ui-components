import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits, expectNotDrawn } from '../../../test/render-counts.js';
import { Breadcrumb } from './breadcrumb.js';

// Every crumb's label is a truncation tooltip, so its draws count the crumbs drawn.

const items = [
  { id: 'home', label: 'Home', href: '#home' },
  { id: 'fruit', label: 'Fruit', href: '#fruit' },
  { id: 'pears', label: 'Pears' },
];

describe('Breadcrumb render cost', () => {
  it('UIC-BREADCRUMB-2.6 renders nothing for a parent render with the same props', async () => {
    const user = userEvent.setup();
    function Host() {
      const [, setTick] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setTick((tick) => tick + 1)}>
            Render again
          </button>
          <Breadcrumb aria-label="Trail" items={items} />
        </>
      );
    }
    const mounting = await countCommits(() => {
      render(<Host />);
    });
    expect(mounting.mounted.TruncationTooltip).toBe(items.length);
    // The first click moves the page to pointer input, which some parts follow on their own.
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    const counts = await countCommits(() =>
      user.click(screen.getByRole('button', { name: 'Render again' })),
    );
    expect(counts.drawn).toMatchObject({ Host: 1 });
    expectNotDrawn(counts, 'TruncationTooltip');
  });
});
