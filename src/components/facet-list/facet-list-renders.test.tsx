import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { countCommits, expectNotDrawn } from '../../../test/render-counts.js';
import { FacetList } from './facet-list.js';

const many = Array.from({ length: 1000 }, (_, index) => ({
  value: `v${index}`,
  label: `Value ${index}`,
  count: index,
}));

describe('FacetList renders', () => {
  it('UIC-FACET-LIST-1.4 reveals a page of values at a time and draws no option again on its own account', async () => {
    const user = userEvent.setup();
    render(<FacetList label="Value" options={many} />);
    await user.click(screen.getByRole('button', { name: 'Show 100 more' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(105);
    const box = screen.getByRole('checkbox', { name: 'Value 3, 3' });
    await user.click(box);
    const counts = await countCommits(() => user.keyboard(' '));
    expect(box).not.toBeChecked();
    expect(counts.drawn.FacetList).toBe(1);
    // No option draws on its own account; each checkbox follows the group's state, which React Aria
    // updates in three passes per tick (it was four, and every option drew again).
    expectNotDrawn(counts, 'FacetOption');
    expect(counts.drawn.Checkbox).toBeLessThanOrEqual(3 * 105 + 3);
  });
});
