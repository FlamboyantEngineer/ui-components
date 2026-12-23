import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { SortDescriptor } from '../../core/props.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Fruit {
  id: string;
  name: string;
  color: string;
  weight: number;
}

const fruit: Fruit[] = [
  { id: 'banana', name: 'Banana', color: 'Yellow', weight: 120 },
  { id: 'apple', name: 'Apple', color: 'Red', weight: 30 },
  { id: 'cherry', name: 'Cherry', color: 'Red', weight: 100 },
  { id: 'lemon', name: 'Lemon', color: 'Yellow', weight: 100 },
];
const columns: TableColumn<Fruit>[] = [
  { id: 'name', header: 'Name', allowsSorting: true },
  { id: 'color', header: 'Color', allowsSorting: true },
  { id: 'weight', header: 'Weight', allowsSorting: true },
];

const names = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent);
const header = (name: string) => screen.getByRole('columnheader', { name: new RegExp(`^${name}`) });

const sortedTable = (sortDescriptors?: SortDescriptor[]) => (
  <Table aria-label="Fruit" rows={fruit} columns={columns} sortDescriptors={sortDescriptors} />
);

// Full React Aria tables driven by userEvent are slow in jsdom on a busy machine.
describe('Table sorting by several columns', { timeout: 15_000 }, () => {
  it('UIC-TABLE-2.6 adds columns with Shift, shows their priority and orders the rows', async () => {
    const user = userEvent.setup();
    const onSortDescriptorsChange = vi.fn();
    const { container } = render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={columns}
        defaultSortDescriptors={[]}
        onSortDescriptorsChange={onSortDescriptorsChange}
      />,
    );
    await user.click(header('Color'));
    await user.keyboard('{Shift>}');
    await user.click(header('Weight'));
    await user.click(header('Weight'));
    await user.keyboard('{/Shift}');
    expect(onSortDescriptorsChange).toHaveBeenLastCalledWith([
      { column: 'color', direction: 'ascending' },
      { column: 'weight', direction: 'descending' },
    ]);
    expect(names()).toEqual(['Cherry', 'Apple', 'Banana', 'Lemon']);
    expect(header('Color')).toHaveAttribute('data-sort-priority', '1');
    expect(header('Color')).toHaveAttribute('aria-sort', 'ascending');
    expect(header('Weight')).toHaveAttribute('data-sort-priority', '2');
    expect(header('Weight')).toHaveAttribute('aria-sort', 'none');
    expect(header('Weight').querySelector('[data-glyph]')).toHaveAttribute(
      'data-glyph',
      'sort-descending',
    );
    expect(header('Name')).not.toHaveAttribute('data-sort-priority');
    expectHooksMatchSpec(container, 'TABLE');
  });

  it('UIC-TABLE-2.6 sorts by one column again on a plain press and with Shift+Enter', async () => {
    const user = userEvent.setup();
    const onSortDescriptorsChange = vi.fn();
    render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={columns}
        defaultSortDescriptors={[
          { column: 'color', direction: 'ascending' },
          { column: 'weight', direction: 'ascending' },
        ]}
        onSortDescriptorsChange={onSortDescriptorsChange}
      />,
    );
    expect(names()).toEqual(['Apple', 'Cherry', 'Lemon', 'Banana']);
    await user.click(header('Name'));
    expect(onSortDescriptorsChange).toHaveBeenLastCalledWith([
      { column: 'name', direction: 'ascending' },
    ]);
    expect(header('Color')).not.toHaveAttribute('data-sort-priority');
    header('Color').focus();
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onSortDescriptorsChange).toHaveBeenLastCalledWith([
      { column: 'name', direction: 'ascending' },
      { column: 'color', direction: 'ascending' },
    ]);
  });

  it('UIC-TABLE-2.6 leaves a caller-owned sort list to the caller', async () => {
    const user = userEvent.setup();
    const onSortDescriptorsChange = vi.fn();
    const sort: SortDescriptor[] = [{ column: 'weight', direction: 'descending' }];
    render(
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={columns}
        sortDescriptors={sort}
        onSortDescriptorsChange={onSortDescriptorsChange}
      />,
    );
    expect(names()).toEqual(['Banana', 'Apple', 'Cherry', 'Lemon']);
    expect(header('Weight')).toHaveAttribute('aria-sort', 'descending');
    await user.click(header('Weight'));
    expect(onSortDescriptorsChange).toHaveBeenCalledWith([]);
    expect(header('Weight')).toHaveAttribute('data-sort-priority', '1');
  });

  it('UIC-TABLE-2.2 drops a sort on a column the table loses, so the column returns unsorted', () => {
    const onSortChange = vi.fn();
    const onSortDescriptorsChange = vi.fn();
    const tables = (shown: readonly TableColumn<Fruit>[]) => (
      <>
        <Table
          aria-label="Single"
          rows={fruit}
          columns={shown}
          defaultSortDescriptor={{ column: 'weight', direction: 'ascending' }}
          onSortChange={onSortChange}
        />
        <Table
          aria-label="Several"
          rows={fruit}
          columns={shown}
          defaultSortDescriptors={[
            { column: 'weight', direction: 'ascending' },
            { column: 'name', direction: 'descending' },
          ]}
          onSortDescriptorsChange={onSortDescriptorsChange}
        />
      </>
    );
    const { rerender } = render(tables(columns));
    const withoutWeight = columns.filter((column) => column.id !== 'weight');
    rerender(tables(withoutWeight));
    expect(onSortChange).toHaveBeenCalledWith(null);
    expect(onSortDescriptorsChange).toHaveBeenCalledWith([
      { column: 'name', direction: 'descending' },
    ]);
    rerender(tables(columns));
    for (const weight of screen.getAllByRole('columnheader', { name: /^Weight/ }))
      expect(weight).toHaveAttribute('aria-sort', 'none');
  });

  it('UIC-COMPOSITION-5.1 UIC-TABLE-2.6 keeps the last controlled sort by several columns once the host lets go of it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const user = userEvent.setup();
    const { rerender } = render(sortedTable([{ column: 'name', direction: 'descending' }]));
    rerender(sortedTable());
    expect(header('Name')).toHaveAttribute('aria-sort', 'descending');
    expect(names()).toEqual(['Lemon', 'Cherry', 'Banana', 'Apple']);
    await user.keyboard('{Shift>}');
    await user.click(header('Color'));
    await user.keyboard('{/Shift}');
    expect(header('Name')).toHaveAttribute('data-sort-priority', '1');
    expect(header('Color')).toHaveAttribute('data-sort-priority', '2');
  });
});
