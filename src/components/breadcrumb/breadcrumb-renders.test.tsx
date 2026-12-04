import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as TooltipModule from '../tooltip/tooltip.js';
import { Breadcrumb } from './breadcrumb.js';

// Every crumb's label is a truncation tooltip, so the props it is drawn with count the crumbs drawn.
// A tooltip updating its own state draws with the props it had, so it adds nothing to the count.
const labelRenders = vi.hoisted(() => ({ count: 0, seen: new WeakSet<object>() }));
vi.mock('../tooltip/tooltip.js', async (importOriginal) => {
  const original = await importOriginal<typeof TooltipModule>();
  return {
    ...original,
    TruncationTooltip: (props: Parameters<typeof original.TruncationTooltip>[0]) => {
      if (!labelRenders.seen.has(props)) labelRenders.count += 1;
      labelRenders.seen.add(props);
      return original.TruncationTooltip(props);
    },
  };
});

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
    render(<Host />);
    expect(labelRenders.count).toBeGreaterThan(0);
    // The first click moves the page to pointer input, which some parts follow on their own.
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    labelRenders.count = 0;
    await user.click(screen.getByRole('button', { name: 'Render again' }));
    expect(labelRenders.count).toBe(0);
  });
});
