import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { stubElementSize } from '../../test/element-size.js';
import { RowMenuButton } from '../../test/menu-fixtures.js';
import { ListView, ListViewItem } from '../components/list-row/list-view.js';
import { Table } from '../components/table/table.js';
import type { TableColumn } from '../components/table/table-rows.js';
import { Tree } from '../components/tree/tree.js';

interface Item {
  id: string;
  name: string;
}

const items = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: `Item ${index}` }));
const getName = (item: Item) => item.name;

const noteRow = (item: Item) => (
  <ListViewItem title={item.name} trailing={<input aria-label={`Note ${item.id}`} />} />
);
// jsdom measures every row as 0 pixels high, so the collections keep fixed rows.
const notes = (count: number) => (
  <div>
    <ListView aria-label="Notes" items={items(count)} rowHeight={40}>
      {noteRow}
    </ListView>
    <button type="button">Elsewhere</button>
  </div>
);
const noteInput = () => screen.getByLabelText('Note r3');

// Full React Aria collections of 100 rows are slow in jsdom on a busy machine.
describe('A list crossing 100 rows', { timeout: 20_000 }, () => {
  it('UIC-LIST-ROW-3.6 keeps the text typed in a row as a row arrives, and follows once focus leaves', async () => {
    stubElementSize(400, 400);
    const user = userEvent.setup();
    const { rerender } = render(notes(100));
    await user.click(noteInput());
    await user.keyboard('draft');
    rerender(notes(101));
    expect(noteInput()).toHaveValue('draft');
    expect(noteInput()).toHaveFocus();
    await user.keyboard('ed');
    expect(noteInput()).toHaveValue('drafted');
    expect(screen.getByRole('grid')).not.toHaveAttribute('data-virtualized');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(screen.getByRole('grid')).toHaveAttribute('data-virtualized', 'true');
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it('UIC-LIST-ROW-3.6 keeps the text typed in a row as the list falls to 100 rows', async () => {
    stubElementSize(400, 400);
    const user = userEvent.setup();
    const { rerender } = render(notes(101));
    await user.click(noteInput());
    await user.keyboard('draft');
    rerender(notes(100));
    expect(noteInput()).toHaveValue('draft');
    expect(noteInput()).toHaveFocus();
  });

  it('UIC-LIST-ROW-3.6 virtualizes at once when more rows arrive than a list draws in full', async () => {
    stubElementSize(400, 400);
    const user = userEvent.setup();
    const { rerender } = render(notes(100));
    await user.click(noteInput());
    rerender(notes(1001));
    expect(screen.getByRole('grid')).toHaveAttribute('data-virtualized', 'true');
  });

  it('UIC-LIST-ROW-3.6 virtualizes at once while a row itself holds focus', async () => {
    stubElementSize(400, 400);
    const user = userEvent.setup();
    const { rerender } = render(notes(100));
    await user.click(screen.getByText('Item 2'));
    rerender(notes(101));
    expect(screen.getByRole('grid')).toHaveAttribute('data-virtualized', 'true');
    await waitFor(() => expect(screen.getByRole('row', { name: 'Item 2' })).toHaveFocus());
  });

  it('UIC-LIST-ROW-3.6 keeps the menu of a row open as a row arrives', async () => {
    stubElementSize(400, 400);
    const user = userEvent.setup();
    const menuRow = (item: Item) => (
      <ListViewItem
        title={item.name}
        trailing={item.id === 'r3' ? <RowMenuButton label="Actions r3" /> : undefined}
      />
    );
    const menus = (count: number) => (
      <ListView aria-label="Menus" items={items(count)} rowHeight={40}>
        {menuRow}
      </ListView>
    );
    const { rerender } = render(menus(100));
    await user.click(screen.getByRole('button', { name: 'Actions r3' }));
    const menu = await screen.findByRole('menu');
    await user.keyboard('{ArrowDown}');
    rerender(menus(101));
    expect(menu).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions r3' })).toHaveFocus());
  });
});

describe('A tree crossing 100 items', { timeout: 20_000 }, () => {
  it('UIC-TREE-4.5 keeps the text typed in a row as items arrive', async () => {
    stubElementSize(400, 400);
    const user = userEvent.setup();
    const renderActions = (item: Item) => <input aria-label={`Note ${item.id}`} />;
    const tree = (count: number) => (
      <Tree
        aria-label="Notes"
        items={items(count)}
        getTextValue={getName}
        renderActions={renderActions}
        rowHeight={28}
      />
    );
    const { rerender } = render(tree(100));
    await user.click(noteInput());
    await user.keyboard('draft');
    rerender(tree(101));
    expect(noteInput()).toHaveValue('draft');
    expect(noteInput()).toHaveFocus();
    act(() => noteInput().blur());
    await waitFor(() =>
      expect(screen.getByRole('treegrid')).toHaveAttribute('data-virtualized', 'true'),
    );
  });
});

describe('A table crossing 100 rows', { timeout: 20_000 }, () => {
  const columns: TableColumn<Item>[] = [
    { id: 'name', header: 'Name', allowsEditing: true, filter: { type: 'text' } },
  ];

  it('UIC-TABLE-7.3 keeps the draft of an open cell editor as a row arrives', async () => {
    stubElementSize(600, 400);
    const user = userEvent.setup();
    const { rerender } = render(
      <Table aria-label="T" rows={items(100)} columns={columns} rowHeight={40} />,
    );
    await user.dblClick(screen.getByText('Item 3'));
    const box = screen.getByRole('textbox');
    await user.clear(box);
    await user.type(box, 'my long draft');
    rerender(<Table aria-label="T" rows={items(101)} columns={columns} rowHeight={40} />);
    expect(screen.getByRole('textbox')).toHaveValue('my long draft');
    expect(box).toHaveFocus();
  });

  it('UIC-TABLE-7.3 UIC-TABLE-2.8 keeps a column filter open while it brings the rows under 100', async () => {
    stubElementSize(600, 400);
    const user = userEvent.setup();
    render(<Table aria-label="T" rows={items(150)} columns={columns} rowHeight={40} />);
    await user.click(screen.getByRole('button', { name: 'Filter Name' }));
    const dialog = screen.getByRole('dialog', { name: 'Filter Name' });
    const box = within(dialog).getByRole('textbox');
    await user.type(box, 'Item 14');
    expect(box).toHaveValue('Item 14');
    expect(box).toHaveFocus();
    await user.clear(box);
    expect(dialog).toBeInTheDocument();
  });
});
