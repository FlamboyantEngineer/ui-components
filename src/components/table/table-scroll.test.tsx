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
}

const items = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({ id: `item-${index}`, name: `Item ${index}` }));
const columns: TableColumn<Item>[] = [{ id: 'name', header: 'Name', isRowHeader: true }];
const scrollArea = (container: HTMLElement) =>
  htmlElement(container.querySelector('.ui-table__scroll'));

describe('Table crossing the automatic virtualization threshold (UIC-TABLE-7.3)', () => {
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
});
