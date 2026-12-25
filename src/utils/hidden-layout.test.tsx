import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { stubElementSize } from '../../test/element-size.js';
import { recordResizes } from '../../test/observers.js';
import { CardGrid, CardGridItem } from '../components/card/card-grid.js';
import { ListView, ListViewItem } from '../components/list-row/list-view.js';
import { Table } from '../components/table/table.js';

const rows = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, index) => ({ id: `r${String(from + index)}` }));

type Rows = ReturnType<typeof rows>;

const collections = [
  [
    'list',
    (items: Rows) => (
      <ListView aria-label="Rows" items={items} virtualized rowHeight={40}>
        {(item) => <ListViewItem title={item.id} trailing={<input aria-label={item.id} />} />}
      </ListView>
    ),
  ],
  [
    'table',
    (items: Rows) => (
      <Table
        aria-label="Rows"
        rows={items}
        virtualized
        rowHeight={40}
        columns={[
          { id: 'id', header: 'Name', renderCell: (item) => <input aria-label={item.id} /> },
        ]}
      />
    ),
  ],
  [
    'card grid',
    (items: Rows) => (
      <CardGrid
        aria-label="Rows"
        items={items}
        virtualized
        minItemSize={{ width: 300, height: 40 }}
      >
        {(item) => (
          <CardGridItem textValue={item.id}>
            <input aria-label={item.id} />
          </CardGridItem>
        )}
      </CardGrid>
    ),
  ],
] as const;

describe.each(collections)('keepDrawnWhileHidden in a %s', (_kind, draw) => {
  it('UIC-COLLECTIONS-1.8 keeps what its items hold while its scroller has no box', async () => {
    const { report, watched } = recordResizes();
    const resize = (width: number, height: number) => {
      stubElementSize(width, height);
      act(() => {
        for (const element of new Set(watched())) report(element, { width, height });
      });
    };
    stubElementSize(320, 200);
    const user = userEvent.setup();
    const { rerender } = render(draw(rows(0, 200)));
    const input = screen.getByRole('textbox', { name: 'r2' });
    await user.type(input, 'typed');
    act(() => input.blur());
    const drawn = screen.getAllByRole('textbox');
    resize(0, 0);
    expect(screen.getAllByRole('textbox')).toEqual(drawn);
    // An item that leaves the data leaves the document too.
    rerender(draw(rows(1, 200)));
    expect(screen.queryByRole('textbox', { name: 'r0' })).not.toBeInTheDocument();
    resize(320, 200);
    expect(screen.getByRole('textbox', { name: 'r2' })).toBe(input);
    expect(input).toHaveValue('typed');
    expect(screen.queryByRole('textbox', { name: 'r100' })).not.toBeInTheDocument();
  });
});
