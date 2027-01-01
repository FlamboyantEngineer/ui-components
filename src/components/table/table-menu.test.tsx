import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MenuEntry } from '../menu/menu.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Fruit {
  id: string;
  name: string;
  count: number;
}

const fruit: Fruit[] = [
  { id: 'apple', name: 'Apple', count: 3 },
  { id: 'pear', name: 'Pear', count: 5 },
];
const columns: TableColumn<Fruit>[] = [
  { id: 'name', header: 'Name', isRowHeader: true },
  { id: 'count', header: 'Count', align: 'end' },
];

/** Entries for a row, or the table's own outside the rows. */
function entries(row: Fruit | null): readonly MenuEntry[] {
  return row
    ? [
        { id: 'open', label: `Open ${row.name}` },
        { id: 'delete', label: `Delete ${row.name}` },
      ]
    : [{ id: 'add', label: 'Add a row' }];
}

describe('Table context menu (UIC-TABLE-20)', () => {
  it('UIC-TABLE-20.1 opens one menu for the row a secondary click lands on, selecting nothing', async () => {
    const user = userEvent.setup();
    const onMenuAction = vi.fn();
    render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={columns}
        selectionMode="multiple"
        menu={entries}
        onMenuAction={onMenuAction}
      />,
    );
    const pear = screen.getByRole('row', { name: /Pear/ });
    await user.pointer({ keys: '[MouseRight]', target: within(pear).getByText('5') });
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Open Pear', 'Delete Pear']);
    expect(pear).toHaveAttribute('aria-selected', 'false');
    await user.click(within(menu).getByRole('menuitem', { name: 'Delete Pear' }));
    expect(onMenuAction).toHaveBeenCalledWith('delete', fruit[1]);
    // Outside the rows the menu is about no row.
    await user.pointer({
      keys: '[MouseRight]',
      target: screen.getByRole('columnheader', { name: 'Count' }),
    });
    await user.click(await screen.findByRole('menuitem', { name: 'Add a row' }));
    expect(onMenuAction).toHaveBeenLastCalledWith('add', null);
  });

  it('UIC-TABLE-20.2 opens below the focused row with Shift+F10 and gives the focus back', async () => {
    const user = userEvent.setup();
    render(<Table aria-label="Fruit" rows={fruit} columns={columns} menu={entries} />);
    const apple = screen.getByRole('row', { name: /Apple/ });
    await user.click(within(apple).getByText('3'));
    const focused = within(apple).getByRole('gridcell', { name: '3' });
    expect(focused).toHaveFocus();
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Open Apple' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(focused).toHaveFocus());
  });

  it('UIC-TABLE-20.2 closes the menu when its row leaves the table', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <Table aria-label="Fruit" rows={fruit} columns={columns} menu={entries} />,
    );
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('Apple') });
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    rerender(<Table aria-label="Fruit" rows={fruit.slice(1)} columns={columns} menu={entries} />);
    await vi.waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('UIC-TABLE-20.1 leaves the browser menu to a table without one', async () => {
    const user = userEvent.setup();
    const seen = vi.fn();
    render(
      <div
        onContextMenu={(event) => {
          seen(event.defaultPrevented);
        }}
      >
        <Table aria-label="Fruit" rows={fruit} columns={columns} />
      </div>,
    );
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('Apple') });
    expect(seen).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
