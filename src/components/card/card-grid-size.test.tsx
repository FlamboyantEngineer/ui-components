import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { Card } from './card.js';
import { CardGrid, CardGridItem } from './card-grid.js';

const cities = [
  { id: 'lisbon', name: 'Lisbon' },
  { id: 'oslo', name: 'Oslo' },
];

const grid = (layout: 'grid' | 'waterfall') => (
  <CardGrid aria-label="Cities" items={cities} layout={layout} virtualized>
    {(city) => (
      <CardGridItem textValue={city.name}>
        <Card title={city.name} role="group" />
      </CardGridItem>
    )}
  </CardGrid>
);

describe('CardGrid without a size', () => {
  it.each(['grid', 'waterfall'] as const)(
    'UIC-CARD-5.2 mounts a virtualized %s layout where nothing gives the grid a size, as in a test host',
    (layout) => {
      const { rerender } = render(grid(layout));
      rerender(grid(layout));
      expect(screen.getByRole('grid', { name: 'Cities' })).toBeInTheDocument();
    },
  );

  it('UIC-CARD-5.2 draws the waterfall cards once the grid has a size', () => {
    stubElementSize(600, 400);
    render(grid('waterfall'));
    const cards = within(screen.getByRole('grid', { name: 'Cities' })).getAllByRole('row');
    expect(cards.map((card) => card.getAttribute('aria-label') ?? card.textContent)).toEqual([
      'Lisbon',
      'Oslo',
    ]);
  });
});
