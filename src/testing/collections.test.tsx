import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { Table, type TableColumn } from '../components/table/index.js';
import { Tree } from '../components/tree/tree.js';
import { getTableCell, toggleTreeItem } from './index.js';

interface Food {
  id: string;
  name: string;
  children?: Food[];
}

const food: Food[] = [
  { id: 'fruit', name: 'Fruit', children: [{ id: 'apple', name: 'Apple' }] },
  { id: 'nuts', name: 'Nuts' },
];

interface Fruit {
  id: string;
  name: string;
  color: string;
  weight: number;
}

const fruit: Fruit[] = [
  { id: 'banana', name: 'Banana', color: 'Yellow', weight: 120 },
  { id: 'apple', name: 'Apple', color: 'Red', weight: 30 },
];

const columns: TableColumn<Fruit>[] = [
  { id: 'name', header: 'Name' },
  { id: 'color', header: 'Color' },
  { id: 'weight', header: 'Weight', align: 'end' },
];

describe('testing collections', () => {
  it('UIC-TESTING-2.5 expands and collapses a tree row from its expand button', async () => {
    const user = userEvent.setup();
    render(<Tree aria-label="Food" items={food} getTextValue={(item: Food) => item.name} />);
    const tree = screen.getByRole('treegrid', { name: 'Food' });
    await toggleTreeItem(user, tree, 'Fruit');
    expect(screen.getByRole('row', { name: 'Fruit' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('row', { name: 'Apple' })).toBeInTheDocument();
    await toggleTreeItem(user, tree, 'Fruit');
    expect(screen.getByRole('row', { name: 'Fruit' })).toHaveAttribute('aria-expanded', 'false');
    await expect(toggleTreeItem(user, tree, 'Nuts')).rejects.toThrow(
      'The tree row Nuts has no children to expand.',
    );
  });

  it('UIC-TESTING-2.6 finds a table cell by row and column names', () => {
    render(<Table aria-label="Fruit" rows={fruit} columns={columns} />);
    const table = screen.getByRole('grid', { name: 'Fruit' });
    expect(getTableCell(table, 'Apple', 'Color')).toHaveTextContent('Red');
    expect(getTableCell(table, 'Banana', /^Weight/)).toHaveTextContent('120');
    expect(getTableCell(table, 'Banana', 'Name')).toHaveAttribute('role', 'rowheader');
  });

  it('UIC-TESTING-2.6 resolves row and column names in the requested table when a cell contains another table', () => {
    const table = (name: string, inner?: ReactNode) => (
      <table aria-label={name}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Color</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Apple</th>
            <td>{name}</td>
          </tr>
          {inner ? (
            <tr>
              <td colSpan={2}>{inner}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    );
    render(table('Outer', table('Inner')));
    for (const name of ['Outer', 'Inner']) {
      const grid = screen.getByRole('table', { name });
      expect(getTableCell(grid, 'Apple', 'Color')).toHaveTextContent(name);
    }
  });

  it.each([false, true])(
    'UIC-TESTING-2.6 rejects omitted columns with explicit header indices %s',
    (indexedHeaders) => {
      render(
        <table aria-label="Partial row" aria-colcount={3}>
          <thead>
            <tr>
              <th scope="col" aria-colindex={indexedHeaders ? 1 : undefined}>
                Name
              </th>
              <th scope="col" aria-colindex={indexedHeaders ? 2 : undefined}>
                Color
              </th>
              <th scope="col" aria-colindex={indexedHeaders ? 3 : undefined}>
                Weight
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" aria-colindex={1}>
                Apple
              </th>
              <td aria-colindex={3}>30</td>
            </tr>
          </tbody>
        </table>,
      );
      const table = screen.getByRole('table', { name: 'Partial row' });
      expect(getTableCell(table, 'Apple', 'Weight')).toHaveTextContent('30');
      expect(() => getTableCell(table, 'Apple', 'Color')).toThrow(
        'No cell in row Apple under Color.',
      );
    },
  );

  it('UIC-TESTING-2.6 finds native table cells without explicit roles and rejects missing cells', () => {
    render(
      <table aria-label="Native fruit">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Color</th>
            <th scope="col">Weight</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Apple</th>
            <td>Red</td>
          </tr>
        </tbody>
      </table>,
    );
    const table = screen.getByRole('table', { name: 'Native fruit' });
    expect(getTableCell(table, 'Apple', 'Color')).toHaveTextContent('Red');
    expect(getTableCell(table, 'Apple', 'Name')).toBe(screen.getByRole('rowheader'));
    expect(() => getTableCell(table, 'Apple', 'Weight')).toThrow(
      'No cell in row Apple under Weight.',
    );
  });
});
