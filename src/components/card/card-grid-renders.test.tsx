import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { CardGrid, CardGridItem } from './card-grid.js';

interface Dish {
  id: string;
  name: string;
}

const dishes: Dish[] = Array.from({ length: 40 }, (_, index) => ({
  id: `dish-${String(index)}`,
  name: `Dish ${String(index)}`,
}));

const renderCard = (dish: Dish) => <CardGridItem textValue={dish.name}>{dish.name}</CardGridItem>;

const grid = (items: Dish[], selectionMode: 'none' | 'multiple' = 'none') => (
  <CardGrid aria-label="Dishes" items={items} selectionMode={selectionMode}>
    {renderCard}
  </CardGrid>
);

describe('CardGrid drawing (UIC-CARD-5.2)', () => {
  it('UIC-CARD-5.2 draws no card when its parent renders with the same props', async () => {
    const { rerender } = render(grid(dishes));
    const same = await countCommits(() => {
      rerender(grid(dishes));
    });
    expect(same.drawn).toEqual({});
  });

  it('UIC-CARD-5.2 UIC-CARD-5.3 draws only the replaced card of a selectable grid', async () => {
    const { rerender } = render(grid(dishes, 'multiple'));
    const edited = await countCommits(() => {
      rerender(
        grid(
          dishes.map((dish) => (dish.id === 'dish-7' ? { ...dish, name: 'Pea risotto' } : dish)),
          'multiple',
        ),
      );
    });
    expect(edited.drawn.CardGridItem).toBe(1);
    expect(edited.drawn.CardGridItemContent).toBe(1);
    expect(screen.getByRole('row', { name: 'Pea risotto' })).toBeVisible();
    expect(screen.getAllByRole('checkbox')).toHaveLength(dishes.length);
  });
});
