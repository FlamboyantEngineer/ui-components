import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { htmlElement } from '../../../test/elements.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Item {
  id: string;
  name: string;
  children?: Item[];
}

const items = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({ id: `item-${index}`, name: `Item ${index}` }));
const columns: TableColumn<Item>[] = [{ id: 'name', header: 'Name', isRowHeader: true }];
const scrollArea = (container: HTMLElement) =>
  htmlElement(container.querySelector('.ui-table__scroll'));

describe('Table crossing the automatic virtualization threshold (UIC-TABLE-7.3)', () => {
  it(
    'UIC-TABLE-7.3 measures the rows of a table that virtualizes by itself, unless a row height is set',
    { timeout: 20_000 },
    () => {
      stubElementSize(600, 400);
      const table = <Table aria-label="Items" rows={items(101)} columns={columns} />;
      const { container, rerender } = render(table);
      expect(container.firstElementChild).toHaveAttribute('data-virtualized', 'true');
      expect(container.firstElementChild).toHaveAttribute('data-measured-rows', 'true');
      for (const props of [{ rowHeight: 40 }, { virtualized: true }, { virtualized: false }]) {
        rerender(<Table aria-label="Items" rows={items(101)} columns={columns} {...props} />);
        expect(container.firstElementChild).not.toHaveAttribute('data-measured-rows');
      }
    },
  );

  it('UIC-TABLE-7.3 keeps focus on its row and the scroll position when rows arrive past 100', async () => {
    stubElementSize(600, 400);
    const user = userEvent.setup();
    const { container, rerender } = render(
      <Table aria-label="Items" rows={items(100)} columns={columns} rowHeight={40} />,
    );
    expect(container.firstElementChild).not.toHaveAttribute('data-virtualized');
    await user.click(screen.getByRole('rowheader', { name: 'Item 2' }));
    await user.keyboard('{ArrowLeft}');
    const row = requireDefined(
      screen.getByRole('rowheader', { name: 'Item 2' }).closest('[role="row"]'),
    );
    expect(row).toHaveFocus();
    scrollArea(container).scrollTop = 80;
    scrollArea(container).dispatchEvent(new Event('scroll'));
    rerender(<Table aria-label="Items" rows={items(101)} columns={columns} rowHeight={40} />);
    expect(container.firstElementChild).toHaveAttribute('data-virtualized', 'true');
    await waitFor(() =>
      expect(
        screen.getByRole('rowheader', { name: 'Item 2' }).closest('[role="row"]'),
      ).toHaveFocus(),
    );
    expect(scrollArea(container).scrollTop).toBe(80);
  });

  it('UIC-TABLE-7.3 leaves focus where the reader put it when they left the table before rows arrive', async () => {
    stubElementSize(600, 400);
    const user = userEvent.setup();
    const { container, rerender } = render(
      <div>
        <Table aria-label="Items" rows={items(100)} columns={columns} rowHeight={40} />
        <p>Notes</p>
      </div>,
    );
    await user.click(screen.getByRole('rowheader', { name: 'Item 2' }));
    await user.click(screen.getByText('Notes'));
    rerender(
      <div>
        <Table aria-label="Items" rows={items(101)} columns={columns} rowHeight={40} />
        <p>Notes</p>
      </div>,
    );
    expect(htmlElement(container.querySelector('.ui-table'))).toHaveAttribute(
      'data-virtualized',
      'true',
    );
    // Give a refocus the frames it would take to draw the row.
    await new Promise((done) => {
      setTimeout(done, 100);
    });
    expect(document.body).toHaveFocus();
    expect(
      screen.getByRole('rowheader', { name: 'Item 2' }).closest('[role="row"]'),
    ).not.toHaveFocus();
  });
});

it('UIC-TABLE-7.3 keeps selection when changing pages crosses the virtualization threshold', async () => {
  stubElementSize(600, 400);
  const rows = [
    { id: 'draft', name: 'Draft' },
    { id: 'archive', name: 'Archive', children: items(120) },
  ];
  const user = userEvent.setup();
  const { container } = render(
    <Table
      aria-label="Items"
      rows={rows}
      columns={columns}
      getChildRows={(row: Item) => row.children}
      selectionMode="multiple"
      defaultSelectedKeys={['draft']}
      pagination={{ pageSize: 1 }}
    />,
  );
  expect(container.firstElementChild).not.toHaveAttribute('data-virtualized');
  const next = screen.getByRole('button', { name: 'Next page' });
  await user.click(next);
  expect(next).toHaveFocus();
  expect(container.firstElementChild).toHaveAttribute('data-virtualized', 'true');
  await user.click(screen.getByRole('button', { name: 'Previous page' }));
  expect(container.firstElementChild).not.toHaveAttribute('data-virtualized');
  expect(screen.getByRole('row', { name: 'Draft' })).toHaveAttribute('aria-selected', 'true');
});
