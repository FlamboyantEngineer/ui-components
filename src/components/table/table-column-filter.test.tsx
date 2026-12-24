import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { Table, type TableProps } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Fruit {
  id: string;
  name: string;
  color: string;
  weight: number;
  picked: string;
}

const fruit: Fruit[] = [
  { id: 'banana', name: 'Banana', color: 'Yellow', weight: 120, picked: '2026-10-02' },
  { id: 'apple', name: 'Apple', color: 'Red', weight: 30, picked: '2026-10-10' },
  { id: 'cherry', name: 'Cherry', color: 'Red', weight: 100, picked: '2026-10-20' },
];
const emptyFruit = { weight: 0, picked: '' };
const columns: TableColumn<Fruit>[] = [
  { id: 'name', header: 'Name', filter: { type: 'text' } },
  { id: 'color', header: 'Color', filter: { type: 'set' } },
  { id: 'weight', header: 'Weight', filter: { type: 'number' } },
  { id: 'picked', header: 'Picked', filter: { type: 'date' } },
];

// An open filter dialog hides the page from assistive technology, so queries include hidden rows.
const names = () =>
  screen.queryAllByRole('rowheader', { hidden: true }).map((cell) => cell.textContent);
const header = (name: string) =>
  screen.getByRole('columnheader', { name: new RegExp(`^${name}`), hidden: true });

function renderFruit(props: Partial<TableProps<Fruit>> = {}) {
  return render(<Table aria-label="Fruit" rows={fruit} columns={columns} {...props} />);
}

async function openFilter(name: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Filter ${name}` }));
  const dialog = screen.getByRole('dialog', { name: `Filter ${name}` });
  // The first filter opened loads the fields' code.
  await waitFor(() => expect(within(dialog).queryByText('Loading')).not.toBeInTheDocument());
  return { user, dialog };
}

// Full React Aria tables and fields driven by userEvent are slow in jsdom on a busy machine.
describe('Table column filters', { timeout: 20_000 }, () => {
  it('UIC-TABLE-2.8 filters by a text column from the header button and clears it', async () => {
    const onFilterChange = vi.fn();
    const { container } = renderFruit({ onFilterChange });
    const button = screen.getByRole('button', { name: 'Filter Name' });
    expect(button.querySelector('[data-glyph]')).toHaveAttribute('data-glyph', 'filter');
    expect(button).toHaveClass('ui-table__column-filter', 'ui-button');
    const { user, dialog } = await openFilter('Name');
    expect(dialog.closest('.ui-table__column-filter-dialog')).not.toBeNull();
    await user.type(within(dialog).getByRole('textbox', { name: 'Contains' }), 'err');
    expect(names()).toEqual(['Cherry']);
    expect(onFilterChange).toHaveBeenLastCalledWith({ columns: { name: 'err' } });
    expect(header('Name')).toHaveAttribute('data-filtered', 'true');
    expectHooksMatchSpec(container, 'TABLE', { slots: ['column-filter'] });
    await user.click(within(dialog).getByRole('button', { name: 'Clear filter' }));
    expect(names()).toEqual(['Banana', 'Apple', 'Cherry']);
    expect(header('Name')).not.toHaveAttribute('data-filtered');
    expect(onFilterChange).toHaveBeenLastCalledWith({ columns: {} });
  });

  it('UIC-TABLE-2.8 returns focus to the filter button when its dialog closes', async () => {
    renderFruit();
    const { user } = await openFilter('Name');
    await user.keyboard('{Escape}');
    const button = screen.getByRole('button', { name: 'Filter Name' });
    await waitFor(() => expect(button).toHaveFocus());
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Filter Name' })).toBeInTheDocument();
  });

  it('UIC-TABLE-2.8 filters by ticked values listed from the rows', async () => {
    renderFruit();
    const { user, dialog } = await openFilter('Color');
    const group = within(dialog).getByRole('group', { name: 'Color' });
    expect(
      within(group)
        .getAllByRole('checkbox')
        .map((box) => box.getAttribute('value')),
    ).toEqual(['Red', 'Yellow']);
    await user.click(within(group).getByRole('checkbox', { name: 'Yellow' }));
    expect(names()).toEqual(['Banana']);
  });

  it('UIC-TABLE-2.8 folds a long list of values, the ticked ones first, with a search', async () => {
    const many = Array.from({ length: 300 }, (_, index) => {
      const code = `Code ${String(index).padStart(3, '0')}`;
      return { ...emptyFruit, id: code, name: code, color: code };
    });
    renderFruit({
      rows: many,
      pagination: { pageSize: 5 },
      defaultFilter: { columns: { color: ['Code 250'] } },
    });
    const { user, dialog } = await openFilter('Color');
    const boxes = () =>
      within(dialog)
        .getAllByRole('checkbox')
        .map((box) => box.getAttribute('value'));
    expect(boxes()).toHaveLength(10);
    expect(boxes().slice(0, 2)).toEqual(['Code 250', 'Code 000']);
    await user.click(within(dialog).getByRole('button', { name: /Show 100 more/ }));
    expect(boxes()).toHaveLength(110);
    await user.type(within(dialog).getByRole('searchbox', { name: 'Filter Color' }), '299');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Code 299' }));
    expect(names()).toEqual(['Code 250', 'Code 299']);
  });

  it('UIC-TABLE-2.8 filters a number column by its bounds', async () => {
    renderFruit();
    const { user, dialog } = await openFilter('Weight');
    const from = within(dialog).getByRole('textbox', { name: 'From' });
    await user.type(from, '50');
    await user.tab();
    expect(names()).toEqual(['Banana', 'Cherry']);
    await user.type(within(dialog).getByRole('textbox', { name: 'To' }), '110');
    await user.tab();
    expect(names()).toEqual(['Cherry']);
  });

  it('UIC-TABLE-2.8 offers a date range field for a date column', async () => {
    renderFruit({
      defaultFilter: { columns: { picked: { start: '2026-10-05', end: '2026-10-15' } } },
    });
    expect(names()).toEqual(['Apple']);
    const { dialog } = await openFilter('Picked');
    expect(within(dialog).getByRole('group', { name: 'Picked' })).toBeInTheDocument();
    expect(header('Picked')).toHaveAttribute('data-filtered', 'true');
  });

  it('UIC-TABLE-2.7 shows a caller-owned filter and leaves the rows to the caller', async () => {
    const onFilterChange = vi.fn();
    renderFruit({
      isFilterable: true,
      filter: { query: 'zzz', columns: { color: ['Red'] } },
      onFilterChange,
    });
    expect(names()).toEqual(['Banana', 'Apple', 'Cherry']);
    const search = screen.getByRole('searchbox', { name: 'Filter rows' });
    expect(search).toHaveValue('zzz');
    expect(header('Color')).toHaveAttribute('data-filtered', 'true');
    const user = userEvent.setup();
    await user.type(search, 'y');
    expect(onFilterChange).toHaveBeenLastCalledWith({
      query: 'zzzy',
      columns: { color: ['Red'] },
    });
    expect(names()).toEqual(['Banana', 'Apple', 'Cherry']);
  });

  it('UIC-TABLE-2.7 starts a table-owned filter from defaultFilter', () => {
    renderFruit({ isFilterable: true, defaultFilter: { query: 'an' } });
    expect(screen.getByRole('searchbox', { name: 'Filter rows' })).toHaveValue('an');
    expect(names()).toEqual(['Banana']);
  });
});

interface Task {
  id: string;
  name: string;
  status: string;
  tasks?: Task[];
}

const taskColumns: TableColumn<Task>[] = [
  { id: 'name', header: 'Name', isRowHeader: true },
  { id: 'status', header: 'Status', filter: { type: 'set' } },
];

function taskTree(grandchildStatus: string): Task[] {
  return [
    {
      id: 'plan',
      name: 'Plan',
      status: 'Open',
      tasks: [
        {
          id: 'draft',
          name: 'Draft',
          status: 'Child only',
          tasks: [{ id: 'review', name: 'Review', status: grandchildStatus }],
        },
      ],
    },
    { id: 'ship', name: 'Ship', status: 'Open' },
  ];
}

function renderTasks(rows: Task[], props: Partial<TableProps<Task>> = {}) {
  return (
    <Table
      aria-label="Tasks"
      rows={rows}
      columns={taskColumns}
      getChildRows={(task) => task.tasks}
      {...props}
    />
  );
}

const statusOptions = (dialog: HTMLElement) =>
  within(within(dialog).getByRole('group', { name: 'Status' }))
    .getAllByRole('checkbox')
    .map((box) => box.getAttribute('value'));

describe('Table set filters over nested rows', { timeout: 20_000 }, () => {
  it('UIC-TABLE-2.8 lists the values of collapsed child and grandchild rows', async () => {
    render(renderTasks(taskTree('Grandchild only')));
    expect(names()).toEqual(['Plan', 'Ship']);
    const { dialog } = await openFilter('Status');
    expect(statusOptions(dialog)).toEqual(['Child only', 'Grandchild only', 'Open']);
  });

  it('UIC-TABLE-2.8 follows a change to the nested rows', async () => {
    const { rerender } = render(renderTasks(taskTree('Grandchild only')));
    rerender(renderTasks(taskTree('Held')));
    const { dialog } = await openFilter('Status');
    expect(statusOptions(dialog)).toEqual(['Child only', 'Held', 'Open']);
  });

  it('UIC-TABLE-2.8 keeps a ticked child value and its ancestors', async () => {
    render(renderTasks(taskTree('Grandchild only'), { defaultExpandedKeys: ['plan', 'draft'] }));
    const { user, dialog } = await openFilter('Status');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Grandchild only' }));
    expect(names()).toEqual(['Plan', 'Draft', 'Review']);
  });

  it('UIC-TABLE-2.8 keeps explicit options as given', async () => {
    const columns: TableColumn<Task>[] = [
      { id: 'name', header: 'Name', isRowHeader: true },
      { id: 'status', header: 'Status', filter: { type: 'set', options: ['Open', 'Closed'] } },
    ];
    render(renderTasks(taskTree('Grandchild only'), { columns }));
    const { dialog } = await openFilter('Status');
    expect(statusOptions(dialog)).toEqual(['Open', 'Closed']);
  });
});
