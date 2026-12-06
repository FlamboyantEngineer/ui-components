import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Part {
  id: string;
  name: string;
}

const parts: Part[] = [
  { id: 'frame', name: 'Frame' },
  { id: 'wheel', name: 'Wheel' },
];
const columns: TableColumn<Part>[] = [{ id: 'name', header: 'Name' }];

const element = (rows: Part[]) => <Table aria-label="Parts" rows={rows} columns={columns} />;

describe('Table memoization (UIC-TABLE-7.6)', () => {
  it('renders no row again when its parent renders with the same props', async () => {
    const { rerender } = render(element(parts));
    const same = await countCommits(() => {
      rerender(element(parts));
    });
    expect(same.drawn).toEqual({});
    const changed = await countCommits(() => {
      rerender(element(parts.map((row) => (row.id === 'wheel' ? { ...row, name: 'Tyre' } : row))));
    });
    expect(changed.drawn).toMatchObject({ TableDataCell: 2, TableCellContent: 1 });
    expect(screen.getByRole('rowheader', { name: 'Tyre' })).toBeVisible();
  });
});
