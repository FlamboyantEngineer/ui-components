// Rows and cards that drag from anywhere, with a text field in each: a drag across the text selects
// it (UIC-DRAG-HANDLE-2.3).

import { useState } from 'react';
import { Board } from '../../src/components/board/board.js';
import { ListView, ListViewItem } from '../../src/components/list-row/list-row.js';
import { Table } from '../../src/components/table/table.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { Tree } from '../../src/components/tree/tree.js';
import { LabOutput } from './lab-output.js';

interface Plant {
  id: string;
}

const plants: Plant[] = [{ id: 'Fern' }, { id: 'Moss' }, { id: 'Sage' }];
const name = (plant: Plant) => plant.id;

const note = (plant: Plant) => (
  <TextField
    label={`Note for ${plant.id}`}
    labelLayout="control-only"
    size="sm"
    defaultValue={`${plant.id} likes shade and water`}
  />
);

function Details() {
  return (
    <Table
      aria-label="Sizes"
      rows={plants}
      columns={[
        { id: 'size', header: 'Size', width: 160, allowsResizing: true, renderCell: name },
        { id: 'pot', header: 'Pot', renderCell: () => 'Clay' },
      ]}
    />
  );
}

export function DragFieldCases() {
  const [moves, setMoves] = useState(0);
  const reorder = { onMove: () => setMoves((count) => count + 1) };
  return (
    <div data-lab-demo="drag-fields" style={{ display: 'grid', gap: 16, maxWidth: 560 }}>
      <ListView aria-label="Plants, list" items={plants} reorder={reorder}>
        {(plant) => <ListViewItem title={plant.id} trailing={note(plant)} />}
      </ListView>
      <Tree
        aria-label="Plants, tree"
        items={plants}
        getTextValue={name}
        renderActions={note}
        reorder={reorder}
      />
      <Table
        aria-label="Plants, table"
        rows={plants}
        columns={[
          { id: 'name', header: 'Name', width: 80, renderCell: name },
          { id: 'note', header: 'Note', renderCell: note },
          {
            id: 'sizes',
            header: 'Sizes',
            width: 260,
            renderCell: (plant) => (plant.id === 'Fern' ? <Details /> : null),
          },
        ]}
        reorder={reorder}
      />
      <Board
        aria-label="Plants, board"
        columns={[{ id: 'all', title: 'All' }]}
        items={plants}
        getColumn={() => 'all'}
        getTextValue={name}
        renderCard={note}
        reorder={reorder}
      />
      <LabOutput name="moves">{moves}</LabOutput>
    </div>
  );
}
