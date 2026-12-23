import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Reading {
  id: string;
  name: string;
  a: number;
  b: number;
}

// More rows than the view draws; a longer list only costs time, as the rest are never drawn.
const readings: Reading[] = Array.from({ length: 40 }, (_, index) => ({
  id: `r${index}`,
  name: `Reading ${index}`,
  a: index,
  b: index * 2,
}));

const columns: TableColumn<Reading>[] = [
  { id: 'name', header: 'Name', isRowHeader: true },
  ...(['a', 'b'] as const).map((id) => ({
    id,
    header: id.toUpperCase(),
    allowsEditing: true,
  })),
];

describe('Table cell editing at scale', () => {
  it('UIC-TABLE-11.1 opening and closing a cell editor renders no other row', async () => {
    stubElementSize(800, 200);
    const user = userEvent.setup();
    let drawnRows = 0;
    const getRowAttributes = () => {
      drawnRows += 1;
      return {};
    };
    render(
      <Table
        aria-label="Readings"
        rows={readings}
        columns={columns}
        rowHeight={40}
        virtualized
        getRowAttributes={getRowAttributes}
      />,
    );
    // The rows in view are counted as they are drawn, so a row drawn again below would be too.
    expect(drawnRows).toBeGreaterThan(1);
    expect(screen.getAllByRole('row').length).toBeLessThan(readings.length);
    const cell = requireDefined(screen.getAllByRole('gridcell')[0]);
    await user.click(cell);
    drawnRows = 0;
    await user.keyboard('{F2}');
    expect(screen.getByRole('textbox')).toHaveFocus();
    const drawnOnOpen = drawnRows;
    drawnRows = 0;
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(drawnOnOpen).toBe(0);
    expect(drawnRows).toBe(0);
  });
});
