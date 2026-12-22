// The long collections of `LongCollectionPanel`: none sets `virtualized` or a row height, so each
// virtualizes by itself above 100 rows and measures them.

import { Board, type BoardColumn } from '../../src/components/board/board.js';
import { ListView, ListViewItem } from '../../src/components/list-row/list-row.js';
import type { TableColumn } from '../../src/components/table/index.js';
import { Table } from '../../src/components/table/table.js';
import { Tree } from '../../src/components/tree/tree.js';
import { LongCollectionPanel, type LongRow } from './long-collection-panel.js';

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
