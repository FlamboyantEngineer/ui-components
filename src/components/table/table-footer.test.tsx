import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Button } from '../button/button.js';
import { Table, type TableProps } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Fruit {
  id: string;
  name: string;
  weight: number;
}

const fruit: Fruit[] = [
  { id: 'apple', name: 'Apple', weight: 30 },
  { id: 'pear', name: 'Pear', weight: 60 },
  { id: 'fig', name: 'Fig', weight: 50 },
];
const columns: TableColumn<Fruit>[] = [
  { id: 'name', header: 'Name', renderFooter: (rows) => `${rows.length} fruit` },
  {
    id: 'weight',
    header: 'Weight',
    align: 'end',
    renderFooter: (rows) => `${rows.reduce((total, row) => total + row.weight, 0)} g`,
  },
];

function renderFruit(props: Partial<TableProps<Fruit>> = {}) {
  return render(<Table aria-label="Fruit" rows={fruit} columns={columns} {...props} />);
}

// Full React Aria tables driven by userEvent are slow in jsdom on a busy machine.
describe('Table summary row', { timeout: 15_000 }, () => {
  it('UIC-TABLE-12.1 names the summary row whichever column has a footer', () => {
    renderFruit({
      columns: columns.map((column) =>
        column.id === 'name' ? { id: column.id, header: column.header } : column,
      ),
    });
    expect(screen.getByRole('row', { name: 'Summary' })).toHaveClass('ui-table__footer-row');
  });

  it('UIC-TABLE-12.1 sums every presented row in a footer row under the rows', async () => {
    const user = userEvent.setup();
    const onRowAction = vi.fn();
    const { container } = renderFruit({
      selectionMode: 'multiple',
      onRowAction,
      renderRowActions: () => null,
      pagination: { pageSize: 1 },
      isFilterable: true,
      defaultFilter: { query: 'p' },
    });
    const footer = htmlElement(container.querySelector('tfoot.ui-table__footer'));
    const row = htmlElement(footer.querySelector('.ui-table__footer-row'));
    const cells = [...row.querySelectorAll('.ui-table__footer-cell')];
    expect(cells.map((cell) => cell.textContent)).toEqual(['', '2 fruit', '90 g', '']);
    expect(cells.map((cell) => cell.getAttribute('data-kind'))).toEqual([
      'selection',
      'data',
      'data',
      'actions',
    ]);
    expect(cells[2]).toHaveAttribute('data-align', 'end');
    expect(cells[2]).toHaveAttribute('data-column', 'weight');
    expect(row.querySelector('[role="checkbox"], input')).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Select All' }));
    expect(row).toHaveAttribute('aria-selected', 'false');
    await user.click(requireDefined(cells[1]));
    await user.keyboard('{Enter}');
    expect(onRowAction).not.toHaveBeenCalled();
    expectHooksMatchSpec(container, 'TABLE', { slots: ['footer', 'footer-row', 'footer-cell'] });
  });

  it('UIC-TABLE-12.1 keeps the summary row of nested rows out of the tree positions', () => {
    const { container } = renderFruit({
      getChildRows: (row) => (row.id === 'apple' ? [{ id: 'crab', name: 'Crab', weight: 5 }] : []),
    });
    expect(screen.getByRole('treegrid', { name: 'Fruit' })).toBeInTheDocument();
    const row = htmlElement(container.querySelector('.ui-table__footer-row'));
    expect(row).toHaveTextContent('3 fruit');
    expect(row).not.toHaveAttribute('aria-posinset');
    expect(row).not.toHaveAttribute('aria-setsize');
  });

  it('UIC-TABLE-12.1 draws no summary row without footers or while a notice shows', () => {
    const { container } = renderFruit({ columns: [{ id: 'name', header: 'Name' }] });
    expect(container.querySelector('.ui-table__footer')).toBeNull();
    const { container: empty } = renderFruit({ rows: [] });
    expect(empty.querySelector('.ui-table__footer')).toBeNull();
  });

  it.each<Partial<TableProps<Fruit>>>([
    { rows: [] },
    { loadingState: 'loading' },
    { errorMessage: 'Try again' },
  ])(
    'UIC-TABLE-1.7 UIC-TABLE-12.1 keeps trailing actions while a notice hides the summary %j',
    async (notice) => {
      const user = userEvent.setup();
      const onPress = vi.fn();
      const onRowAction = vi.fn();
      renderFruit({
        ...notice,
        onRowAction,
        trailingContent: <Button onPress={onPress}>Add fruit</Button>,
      });
      expect(screen.queryByRole('row', { name: 'Summary' })).not.toBeInTheDocument();
      const add = screen.getByRole('button', { name: 'Add fruit' });
      await user.click(add);
      expect(onPress).toHaveBeenCalledOnce();
      expect(onRowAction).not.toHaveBeenCalled();
    },
  );

  it('UIC-TABLE-12.1 UIC-TABLE-7.3 keeps the summary row of a virtualized table out of view on the page', () => {
    // React Aria's virtualizer treats an unmocked test DOM as infinitely large.
    const sizes = { clientWidth: 600, clientHeight: 200 };
    for (const [name, value] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
    }
    const many = Array.from({ length: 500 }, (_, index) => ({
      id: `fruit-${index}`,
      name: `Fruit ${index + 1}`,
      weight: 1,
    }));
    try {
      renderFruit({ rows: many, virtualized: true, rowHeight: 28 });
      const footer = requireDefined(document.querySelector('.ui-table__footer'));
      const summary = within(htmlElement(footer)).getByRole('row');
      expect(summary).toHaveTextContent('500 fruit500 g');
      expect(screen.queryByRole('row', { name: /Fruit 500/ })).not.toBeInTheDocument();
      // The header, 500 rows and the summary: the summary is the grid's last row.
      expect(screen.getByRole('grid')).toHaveAttribute('aria-rowcount', '502');
      expect(summary).toHaveAttribute('aria-rowindex', '502');
    } finally {
      for (const name of Object.keys(sizes)) {
        Reflect.deleteProperty(HTMLElement.prototype, name);
      }
    }
  });
});
