import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as PrimitivesModule from '../../primitives/index.js';
import { ListView, ListViewItem } from './list-view.js';

type Primitives = typeof PrimitivesModule;

// Counts React Aria's renders of each row's content at the primitives boundary; the rows are
// otherwise unchanged.
const rowRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('../../primitives/index.js', async (importOriginal) => {
  const primitives = await importOriginal<Primitives>();
  const { GridListItem } = primitives;
  function CountedGridListItem({ children, ...props }: Parameters<typeof GridListItem>[0]) {
    return (
      <GridListItem {...props}>
        {(state) => {
          rowRenders.count += 1;
          return typeof children === 'function' ? children(state) : children;
        }}
      </GridListItem>
    );
  }
  return { ...primitives, GridListItem: CountedGridListItem };
});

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
  it('renders no row again when its parent renders with the same props', () => {
    const { rerender } = render(element(fruit));
    expect(rowRenders.count).toBeGreaterThan(0);
    rowRenders.count = 0;
    rerender(element(fruit));
    expect(rowRenders.count).toBe(0);
    rerender(
      element(fruit.map((item) => (item.id === 'apple' ? { ...item, name: 'Apricot' } : item))),
    );
    expect(rowRenders.count).toBeGreaterThan(0);
    expect(screen.getByRole('row', { name: 'Apricot' })).toBeVisible();
  });
});
