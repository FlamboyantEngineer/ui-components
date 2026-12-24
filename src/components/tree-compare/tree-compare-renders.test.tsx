import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CompareTreeNode } from '../../utils/compare-trees.js';
import { TreeCompare } from './tree-compare.js';

/**
 * Eight parents of two children each; the right side renames the last child of each. Drawing every
 * row takes at least 16 cells, more than an expansion may draw, without a grid slow to render.
 */
function parents(revision: 'left' | 'right'): CompareTreeNode[] {
  return Array.from({ length: 8 }, (_, index) => ({
    id: `p${index}`,
    label: `Parent ${index}`,
    children: [
      { id: `p${index}-a`, label: `Child ${index}a` },
      {
        id: `p${index}-b`,
        label: revision === 'right' ? `Child ${index}b, new` : `Child ${index}b`,
      },
    ],
  }));
}

const left = parents('left');
const right = parents('right');

describe('TreeCompare rendering (UIC-TREE-COMPARE-3.3)', () => {
  it('draws only the rows an expansion changes', async () => {
    const user = userEvent.setup();
    const renderLabel = vi.fn((node: CompareTreeNode) => node.label);
    render(
      <TreeCompare
        aria-label="Parents"
        left={left}
        right={right}
        defaultExpandedKeys={[]}
        renderLabel={renderLabel}
      />,
    );
    const parent = screen.getByRole('row', { name: 'Parent 0' });
    renderLabel.mockClear();
    await user.click(parent);
    await user.keyboard('{ArrowRight}');
    expect(parent).toHaveAttribute('aria-expanded', 'true');
    // The parent and its two new children, each with two cells.
    expect(renderLabel.mock.calls.length).toBeLessThanOrEqual(12);
  });

  it('compares the trees again only when they change, not for a new isEqual function', async () => {
    const user = userEvent.setup();
    const compared = vi.fn();
    const draw = () => (
      <TreeCompare
        aria-label="Parents"
        left={left}
        right={right}
        isEqual={(a, b) => {
          compared();
          return a.label === b.label;
        }}
      />
    );
    const { rerender } = render(draw());
    const calls = compared.mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    await user.click(screen.getByRole('row', { name: 'Parent 1' }));
    rerender(draw());
    expect(screen.getByRole('row', { name: 'Parent 1' })).toHaveAttribute('aria-expanded', 'false');
    expect(compared).toHaveBeenCalledTimes(calls);
  });
});
