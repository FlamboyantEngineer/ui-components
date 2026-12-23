import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { ListView, ListViewItem } from './list-view.js';

const fruit = [
  { id: 'apple', name: 'Apple' },
  { id: 'banana', name: 'Banana' },
];

const renderRow = (item: (typeof fruit)[number]) => <ListViewItem title={item.name} />;

const element = (items: typeof fruit) => (
  <ListView aria-label="Fruit" items={items}>
    {renderRow}
  </ListView>
);

describe('ListView memoization (UIC-LIST-ROW-3.7)', () => {
  it('renders no row again when its parent renders with the same props', async () => {
    const { rerender } = render(element(fruit));
    const same = await countCommits(() => {
      rerender(element(fruit));
    });
    expect(same.drawn.ListRowContent).toBeUndefined();
    const changed = await countCommits(() => {
      rerender(
        element(fruit.map((item) => (item.id === 'apple' ? { ...item, name: 'Apricot' } : item))),
      );
    });
    expect(changed.drawn.ListRowContent).toBeGreaterThan(0);
    expect(screen.getByRole('row', { name: 'Apricot' })).toBeVisible();
  });

  it('UIC-LIST-ROW-3.7 follows a disabledKeys Set the host changes in place', () => {
    const disabledKeys = new Set(['apple']);
    const list = () => (
      <ListView
        aria-label="Fruit"
        items={fruit}
        selectionMode="multiple"
        disabledKeys={disabledKeys}
      >
        {renderRow}
      </ListView>
    );
    const { rerender } = render(list());
    expect(screen.getByRole('row', { name: 'Apple' })).toHaveAttribute('aria-disabled', 'true');
    disabledKeys.add('banana');
    disabledKeys.delete('apple');
    rerender(list());
    expect(screen.getByRole('row', { name: 'Apple' })).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('row', { name: 'Banana' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('UIC-LIST-ROW-3.7 draws no row text again on a selection or a focus move', async () => {
    const user = userEvent.setup();
    render(
      <ListView aria-label="Fruit" items={fruit} selectionMode="multiple">
        {renderRow}
      </ListView>,
    );
    await user.click(screen.getByRole('row', { name: 'Banana' }));
    const moved = await countCommits(() => user.keyboard('{ArrowUp} '));
    expect(screen.getByRole('row', { name: 'Apple' })).toHaveAttribute('aria-selected', 'true');
    expect(moved.drawn).not.toHaveProperty('ListRowContent');
  });
});
