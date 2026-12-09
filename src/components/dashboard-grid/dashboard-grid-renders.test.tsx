import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits, totalDrawn } from '../../../test/render-counts.js';
import { DashboardGrid, type DashboardGridItem } from './dashboard-grid.js';
import { DashboardTile } from './dashboard-tile.js';

const tiles: DashboardGridItem[] = Array.from({ length: 20 }, (_, index) => ({
  id: `tile-${index}`,
  x: (index % 4) * 3,
  y: Math.floor(index / 4) * 2,
  w: 3,
  h: 2,
}));

const renderTile = (item: DashboardGridItem) => (
  <DashboardTile label={`Tile ${String(item.id)}`}>
    <p>{String(item.id)}</p>
  </DashboardTile>
);

function Board() {
  const [layout, setLayout] = useState(tiles);
  return (
    <DashboardGrid aria-label="Overview" layout={layout} onLayoutChange={setLayout} isEditing>
      {renderTile}
    </DashboardGrid>
  );
}

describe('DashboardGrid render cost', () => {
  it('UIC-DASHBOARD-GRID-1.1 draws only the tile whose committed size changed', async () => {
    const user = userEvent.setup();
    render(<Board />);
    const resize = screen.getByRole('button', { name: 'Resize Tile tile-19' });
    resize.focus();
    const resizing = await countCommits(() => user.keyboard('{ArrowLeft}'));
    expect(screen.getByRole('status')).toHaveTextContent('resized to 2 columns by 2 rows');
    // Every tile drew again before (205 components at 20 tiles); now the resized one alone (15).
    expect(resizing.drawn.DashboardTile).toBe(1);
    expect(totalDrawn(resizing)).toBeLessThan(30);
  });
});
