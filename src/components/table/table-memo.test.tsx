import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as PrimitivesModule from '../../primitives/index.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

type Primitives = typeof PrimitivesModule;

// Counts React Aria's renders of each cell's content at the primitives boundary; the cells are
// otherwise unchanged.
const cellRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('../../primitives/index.js', async (importOriginal) => {
  const primitives = await importOriginal<Primitives>();
  const { Cell } = primitives;
  function CountedCell({ children, ...props }: Parameters<typeof Cell>[0]) {
    return (
      <Cell {...props}>
        {(state) => {
          cellRenders.count += 1;
          return typeof children === 'function' ? children(state) : children;
        }}
      </Cell>
    );
  }
  return { ...primitives, Cell: CountedCell };
});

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
  it('renders no row again when its parent renders with the same props', () => {
    const { rerender } = render(element(parts));
    expect(cellRenders.count).toBeGreaterThan(0);
    cellRenders.count = 0;
    rerender(element(parts));
    expect(cellRenders.count).toBe(0);
    rerender(element(parts.map((row) => (row.id === 'wheel' ? { ...row, name: 'Tyre' } : row))));
    expect(cellRenders.count).toBeGreaterThan(0);
    expect(screen.getByRole('rowheader', { name: 'Tyre' })).toBeVisible();
  });
});
