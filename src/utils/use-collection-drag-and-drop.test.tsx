import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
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

const list = (isReordering: boolean, rows = items) => (
  <ListView
    aria-label="Fruit"
    items={rows}
    reorder={isReordering ? { onMove: vi.fn() } : undefined}
  >
    {(item) => <ListViewItem title={item.name} />}
  </ListView>
);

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
    const { rerender } = render(list(false));
    rerender(list(true));
    expect(screen.getByRole('row', { name: 'Apple' })).toHaveAttribute('draggable', 'true');
    rerender(list(false));
    rerender(list(true));
    expect(readDragWarnings(warn)).toEqual([]);
  });
});

const fruitBoard = (
  <Board
    aria-label="Fruit"
    columns={[
      { id: 'todo', title: 'To do' },
      { id: 'done', title: 'Done' },
    ]}
    items={items}
    getColumn={(item) => item.column}
    getTextValue={readName}
    renderCard={readName}
    reorder={{ onMove: vi.fn() }}
    onColumnMove={vi.fn()}
  />
);

const collections = [
  { name: 'list', collection: list(true) },
  { name: 'board', collection: fruitBoard },
  {
    name: 'table',
    collection: (
      <Table
        aria-label="Fruit"
        rows={items}
        columns={[{ id: 'name', header: 'Name' }]}
        reorder={{ onMove: vi.fn() }}
      />
    ),
  },
  {
    name: 'tree',
    collection: (
      <Tree
        aria-label="Fruit"
        items={items}
        getTextValue={readName}
        reorder={{ onMove: vi.fn() }}
      />
    ),
  },
];

const countButton = () => screen.queryByRole('button', { name: 'Count' });

describe('A keyboard drag whose item leaves the page', () => {
  const onCount = vi.fn();
  const page = (content: ReactNode) => (
    <>
      <button type="button" onClick={onCount}>
        Count
      </button>
      {content}
    </>
  );

  /** Drags the first item with the keyboard from the first control in it, then shows `next`. */
  async function removeWhileDragging(shown: ReactNode, next: ReactNode) {
    onCount.mockClear();
    const user = userEvent.setup();
    const { rerender } = render(page(shown));
    act(() => screen.getByRole('row', { name: /Apple/ }).focus());
    await user.keyboard('{ArrowRight}{Enter}');
    try {
      // The drag hides the rest of the page.
      await waitFor(() => expect(countButton()).toBeNull());
      rerender(page(next));
      await waitFor(() => expect(countButton()).not.toBeNull());
      await user.click(screen.getByRole('button', { name: 'Count' }));
      expect(onCount).toHaveBeenCalledTimes(1);
    } finally {
      // A failed assertion must still end the drag before this worker runs another test.
      await user.keyboard('{Escape}');
    }
  }

  it.each(collections)(
    'UIC-DRAG-INTERACTIONS-3.1 gives the page back when the $name goes away',
    async ({ collection }) => {
      await removeWhileDragging(collection, <p>Another page</p>);
      expect(screen.getByText('Another page')).toBeInTheDocument();
    },
  );

  it('UIC-DRAG-INTERACTIONS-3.1 gives the page back when the dragged row alone is removed', async () => {
    await removeWhileDragging(list(true), list(true, items.slice(1)));
    expect(screen.getAllByRole('row')).toHaveLength(1);
  });

  it('UIC-DRAG-INTERACTIONS-3.1 gives the page back when a dragged board column goes away', async () => {
    onCount.mockClear();
    const user = userEvent.setup();
    const { rerender } = render(page(fruitBoard));
    act(() => screen.getByRole('button', { name: 'Move column To do' }).focus());
    await user.keyboard('{Enter}');
    try {
      await waitFor(() => expect(countButton()).toBeNull());
      rerender(page(null));
      await waitFor(() => expect(countButton()).not.toBeNull());
      await user.click(screen.getByRole('button', { name: 'Count' }));
      expect(onCount).toHaveBeenCalledTimes(1);
    } finally {
      await user.keyboard('{Escape}');
    }
  });
});
