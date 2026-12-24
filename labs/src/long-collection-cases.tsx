// The long collections of `LongCollectionPanel`: none sets `virtualized` or a row height, so each
// virtualizes by itself above 100 rows and measures them.

import { type ReactNode, useState } from 'react';
import { Board, type BoardColumn } from '../../src/components/board/board.js';
import { Button } from '../../src/components/button/button.js';
import { ListView, ListViewItem } from '../../src/components/list-row/list-row.js';
import { Popover, PopoverTrigger } from '../../src/components/popover/popover.js';
import type { TableColumn } from '../../src/components/table/index.js';
import { Table } from '../../src/components/table/table.js';
import { Tree } from '../../src/components/tree/tree.js';
import { LongCollectionPanel, type LongRow, longRows } from './long-collection-panel.js';

const name = (row: LongRow) => row.name;

export function LongPanelList() {
  return (
    <LongCollectionPanel name="long-panel">
      {(rows) => (
        <ListView aria-label="Items, long panel" items={rows}>
          {(row) => <ListViewItem title={row.name} />}
        </ListView>
      )}
    </LongCollectionPanel>
  );
}

export function LongPanelTree() {
  return (
    <LongCollectionPanel name="long-panel">
      {(rows) => <Tree aria-label="Items, long panel" items={rows} getTextValue={name} />}
    </LongCollectionPanel>
  );
}

/**
 * A tree under a heading that stays in view: the heading is outside the box the tree scrolls in,
 * which the tree fills whether it draws every row or virtualizes. The panel would scroll what stuck
 * out of the tree, such as its rows' hidden checkbox inputs.
 */
export function HeadedPanelTree() {
  const [count, setCount] = useState(60);
  return (
    <div data-lab-demo="headed-panel" style={{ display: 'grid', gap: 8 }}>
      <div>
        <Button size="sm" onPress={() => setCount(count === 60 ? 400 : 60)}>
          {count === 60 ? 'Bring 340 more' : 'Keep 60'}
        </Button>
      </div>
      <div
        data-lab-panel
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          width: 400,
          height: 240,
          overflow: 'auto',
        }}
      >
        <p style={{ margin: 0, padding: '6px 8px', fontWeight: 600 }}>Items on this shelf</p>
        <div style={{ flex: 1, minHeight: 0 }}>
          <Tree
            aria-label="Items under a heading"
            items={longRows.slice(0, count)}
            getTextValue={name}
            selectionMode="multiple"
            checkboxSelection
          />
        </div>
      </div>
    </div>
  );
}

const popoverRows = Array.from({ length: 200 }, (_, index) => ({
  id: `shelf-${index + 1}`,
  name: `Shelf ${index + 1}`,
}));

/** A long collection in popovers that take their width from their content: a short title, or none. */
function PopoverCases({ children }: { children: ReactNode }) {
  const content = <div style={{ height: 200 }}>{children}</div>;
  return (
    <div data-lab-demo="long-popover" style={{ display: 'flex', gap: 8 }}>
      <PopoverTrigger>
        <Button size="sm">Open the shelves</Button>
        <Popover title="Shelves">{content}</Popover>
      </PopoverTrigger>
      <PopoverTrigger>
        <Button size="sm">Open without a title</Button>
        <Popover aria-label="Shelves">{content}</Popover>
      </PopoverTrigger>
    </div>
  );
}

export function PopoverTree() {
  return (
    <PopoverCases>
      <Tree aria-label="Shelves" items={popoverRows} getTextValue={(shelf) => shelf.name} />
    </PopoverCases>
  );
}

export function PopoverList() {
  return (
    <PopoverCases>
      <ListView aria-label="Shelves" items={popoverRows}>
        {(shelf) => <ListViewItem title={shelf.name} />}
      </ListView>
    </PopoverCases>
  );
}

const noteColumns: TableColumn<LongRow>[] = [
  { id: 'name', header: 'Name', width: 120 },
  { id: 'note', header: 'Note', cellWrap: 'wrap' },
];

export function LongPanelTable() {
  return (
    <LongCollectionPanel name="long-panel">
      {(rows) => (
        <Table aria-label="Items, long panel" rows={rows} columns={noteColumns} rowHeight="auto" />
      )}
    </LongCollectionPanel>
  );
}

const boardColumns: BoardColumn[] = [{ id: 'todo', title: 'To do' }];

export function LongPanelBoard() {
  return (
    <LongCollectionPanel name="long-panel" initialCount={400}>
      {(rows) => (
        <Board
          aria-label="Items, long panel"
          columns={boardColumns}
          items={rows}
          getColumn={() => 'todo'}
          getTextValue={name}
          renderCard={(row) => (
            <div>
              {row.name}
              {row.note === 'One line' ? null : <p>{row.note}</p>}
            </div>
          )}
        />
      )}
    </LongCollectionPanel>
  );
}
