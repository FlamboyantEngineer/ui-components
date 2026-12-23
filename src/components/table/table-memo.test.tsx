import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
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

  it('UIC-TABLE-7.6 draws no header or cell when the reader goes from pointer to keyboard', async () => {
    const user = userEvent.setup();
    render(
      <>
        {element(parts)}
        <input aria-label="Note" />
      </>,
    );
    await user.click(screen.getByRole('textbox', { name: 'Note' }));
    const typed = await countCommits(() => user.keyboard('a'));
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('a');
    expect(typed.drawn).not.toHaveProperty('DataColumnView');
    expect(typed.drawn).not.toHaveProperty('TableDataCell');
  });
});
