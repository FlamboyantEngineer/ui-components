import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../test/element-size.js';
import { ListView, ListViewItem } from '../components/list-row/list-view.js';
import { Table } from '../components/table/table.js';

const rows = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, index) => ({
    id: `r${from + index}`,
    name: `Row ${from + index}`,
  }));

type Rows = ReturnType<typeof rows>;

const collections = [
  {
    kind: 'list',
    end: '{End}',
    draw: (items: Rows, onAction?: (key: string | number) => void) => (
      <ListView aria-label="Rows" items={items} rowHeight={40} onAction={onAction}>
        {(item) => <ListViewItem title={item.name} />}
      </ListView>
    ),
  },
  {
    kind: 'table',
    end: '{Control>}{End}{/Control}',
    draw: (items: Rows, onAction?: (key: string | number) => void) => (
      <Table
        aria-label="Rows"
        rows={items}
        rowHeight={40}
        columns={[{ id: 'name', header: 'Name' }]}
        onRowAction={onAction}
      />
    ),
  },
];

/** The row that has the focus, itself or through a cell in it. */
function focusedRowText() {
  return document.activeElement?.closest('[role="row"]')?.textContent;
}

describe.each(collections)('keepItemsFindable in a $kind', ({ end, draw }) => {
  it.each([1, 10, 40])(
    'UIC-PRIMITIVES-3.13 keeps the focus on its row when %i rows arrive above it',
    async (added) => {
      stubElementSize(300, 300);
      const user = userEvent.setup();
      const onAction = vi.fn();
      const { rerender } = render(draw(rows(100, 300), onAction));
      await user.tab();
      await user.keyboard(end);
      expect(focusedRowText()).toContain('Row 299');
      rerender(draw(rows(100 - added, 300), onAction));
      expect(focusedRowText()).toContain('Row 299');
      await user.keyboard('{Enter}');
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onAction.mock.calls[0]?.[0]).toBe('r299');
    },
  );

  it.each([0.3, 0.7, 0.85])(
    'UIC-PRIMITIVES-3.13 reaches the last row with End from %f of the height',
    async (part) => {
      stubElementSize(300, 300);
      const user = userEvent.setup();
      render(draw(rows(0, 300)));
      await user.tab();
      await user.keyboard('{ArrowDown}');
      const scroller = screen.getByRole('grid', { name: 'Rows' });
      for (let step = 1; step <= 20; step += 1) {
        scroller.scrollTop = (300 * 40 * part * step) / 20;
        // eslint-disable-next-line testing-library/prefer-user-event -- a scroll, which user-event does not make
        fireEvent.scroll(scroller);
      }
      await user.keyboard(end);
      expect(focusedRowText()).toContain('Row 299');
    },
  );
});
