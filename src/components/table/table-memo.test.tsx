import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { IntersectionObserverStub } from '../../../test/observers.js';
import { countCommits } from '../../../test/render-counts.js';
import type { Selection } from '../../core/props.js';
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

const pinnedTable = (rows: Part[]) => (
  <Table aria-label="Parts" rows={rows} columns={columns} pinnedRows={{ top: ['p0'] }} />
);

describe('Table memoization (UIC-TABLE-7.6)', () => {
  it('UIC-TABLE-7.6 renders no row again when its parent renders with the same props', async () => {
    const { rerender } = render(element(parts));
    const same = await countCommits(() => {
      rerender(element(parts));
    });
    expect(same.drawn).toEqual({});
    const changed = await countCommits(() => {
      rerender(element(parts.map((row) => (row.id === 'wheel' ? { ...row, name: 'Tyre' } : row))));
    });
    expect(changed.drawn).toMatchObject({ TableDataRow: 1, TableDataCell: 1, TableCellContent: 1 });
    expect(screen.getByRole('rowheader', { name: 'Tyre' })).toBeVisible();
  });

  it('UIC-TABLE-7.6 draws only the replaced row of a long table, pinned rows included', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      id: `p${index}`,
      name: `Part ${index}`,
    }));
    const { rerender } = render(pinnedTable(many));
    const edited = await countCommits(() => {
      rerender(pinnedTable(many.map((row) => (row.id === 'p7' ? { ...row, name: 'Spoke' } : row))));
    });
    expect(edited.drawn.TableDataRow).toBe(1);
    expect(edited.drawn.TableDataCell).toBe(1);
    expect(screen.getByRole('rowheader', { name: 'Spoke' })).toBeVisible();
  });

  it('UIC-TABLE-7.6 draws no row when only column widths change', async () => {
    const twoColumns: TableColumn<Part>[] = [
      { id: 'name', header: 'Name', allowsResizing: true },
      { id: 'id', header: 'Id' },
    ];
    const sized = (width: number) => (
      <Table
        aria-label="Parts"
        rows={parts}
        columns={twoColumns}
        columnLayout={{ widths: { name: width } }}
      />
    );
    const { rerender } = render(sized(120));
    const resized = await countCommits(() => {
      rerender(sized(180));
    });
    expect(resized.drawn).not.toHaveProperty('TableDataRow');
    expect(resized.drawn).not.toHaveProperty('TableDataCell');
  });

  it.each([
    ['columns that stay', columns],
    ['columns that reorder', columns.map((column) => ({ ...column, allowsReordering: true }))],
  ])(
    'UIC-TABLE-7.6 draws no header or cell of a table with %s when the reader goes from pointer to keyboard',
    async (_kind, drawnColumns) => {
      const user = userEvent.setup();
      render(
        <>
          <Table aria-label="Parts" rows={parts} columns={drawnColumns} />
          <input aria-label="Note" />
        </>,
      );
      await user.click(screen.getByRole('textbox', { name: 'Note' }));
      const typed = await countCommits(() => user.keyboard('a'));
      expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('a');
      expect(typed.drawn).not.toHaveProperty('DataColumn');
      expect(typed.drawn).not.toHaveProperty('TableDataCell');
    },
  );

  it('UIC-TABLE-7.6 draws the rows once, and no header, when a row is selected', async () => {
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    const user = userEvent.setup();
    const everything: TableColumn<Part>[] = [
      {
        id: 'name',
        header: 'Name',
        filter: { type: 'text' },
        allowsSorting: true,
        allowsResizing: true,
        allowsReordering: true,
        pin: 'start',
        renderFooter: (rows) => rows.length,
      },
      { id: 'id', header: 'Id' },
    ];
    function Host() {
      const [selected, setSelected] = useState<Selection>(new Set());
      return (
        <Table
          aria-label="Parts"
          rows={parts}
          columns={everything}
          selectionMode="multiple"
          selectedKeys={selected}
          onSelectionChange={setSelected}
          emptyState={<p>None</p>}
          loadingMessage={<p>Loading</p>}
          onLoadMore={() => {}}
          onRetry={() => {}}
        />
      );
    }
    render(<Host />);
    const box = screen.getByRole('checkbox', { name: /Wheel/ });
    await user.click(screen.getByRole('checkbox', { name: /Frame/ }));
    const selected = await countCommits(() => user.click(box));
    expect(box).toBeChecked();
    // One part each of the header, the footer and the body, which are drawn whenever those are.
    expect(selected.drawn).not.toHaveProperty('DataColumn');
    expect(selected.drawn).not.toHaveProperty('TableSummaryRow');
    expect(selected.drawn).not.toHaveProperty('TableLoader');
    expect(selected.drawn).not.toHaveProperty('TableDataRow');
  });
});
