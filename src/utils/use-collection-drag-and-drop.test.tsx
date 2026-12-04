import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Board } from '../components/board/board.js';
import { ListView, ListViewItem } from '../components/list-row/list-view.js';
import { Table } from '../components/table/table.js';
import { Tree } from '../components/tree/tree.js';

const items = [
  { id: 'apple', name: 'Apple', column: 'todo' },
  { id: 'pear', name: 'Pear', column: 'todo' },
];
const readName = (item: (typeof items)[number]) => item.name;

/** React Aria's development warnings about drag hooks and drag buttons. */
function readDragWarnings(warn: { mock: { calls: unknown[][] } }): string[] {
  return warn.mock.calls.map((call) => String(call[0])).filter((text) => /drag/i.test(text));
}

describe('useCollectionDragAndDrop (UIC-LIST-ROW-3.5, UIC-TABLE-5.1, UIC-TREE-REORDER-1.1, UIC-BOARD-2.2)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives collections that do not reorder no drag state and no drag warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(
      <>
        <Table aria-label="Fruit table" rows={items} columns={[{ id: 'name', header: 'Name' }]} />
        <Tree aria-label="Fruit tree" items={items} getTextValue={readName} />
        <ListView aria-label="Fruit list" items={items}>
          {(item) => <ListViewItem title={item.name} />}
        </ListView>
        <Board
          aria-label="Fruit board"
          columns={[{ id: 'todo', title: 'To do' }]}
          items={items}
          getColumn={(item) => item.column}
          getTextValue={readName}
          renderCard={readName}
        />
      </>,
    );
    expect(screen.getAllByRole('row', { name: /Apple/ }).length).toBeGreaterThan(3);
    expect(document.querySelector('[data-allows-dragging], [draggable]')).toBeNull();
    expect(readDragWarnings(warn)).toEqual([]);
  });

  it('warns about nothing when reordering turns on after mount, and again off and on', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const list = (isReordering: boolean) => (
      <ListView
        aria-label="Fruit"
        items={items}
        reorder={isReordering ? { onMove: vi.fn() } : undefined}
      >
        {(item) => <ListViewItem title={item.name} />}
      </ListView>
    );
    const { rerender } = render(list(false));
    rerender(list(true));
    expect(screen.getByRole('row', { name: 'Apple' })).toHaveAttribute('draggable', 'true');
    rerender(list(false));
    rerender(list(true));
    expect(readDragWarnings(warn)).toEqual([]);
  });
});
