import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import { DropdownMenu } from '../../src/components/dropdown-menu/dropdown-menu.js';
import {
  type TableCellEdit,
  type TableColumn,
  type TablePinnedRows,
  useTableEditHistory,
} from '../../src/components/table/index.js';
import { Table } from '../../src/components/table/table.js';
import { LabOutput } from './lab-output.js';

interface Plant {
  id: string;
  name: string;
  family: string;
  height: number;
  note: string;
}

const plants: Plant[] = [
  { id: 'basil', name: 'Basil', family: 'Mint', height: 45, note: 'Sweet, "Genovese"' },
  { id: 'chive', name: 'Chive', family: 'Onion', height: 30, note: 'Hollow leaves' },
  { id: 'dill', name: 'Dill', family: 'Carrot', height: 90, note: '=Feathery' },
  { id: 'fennel', name: 'Fennel', family: 'Carrot', height: 150, note: 'Bulb\nand fronds' },
  { id: 'mint', name: 'Mint', family: 'Mint', height: 60, note: 'Spreads, fast' },
  { id: 'sage', name: 'Sage', family: 'Mint', height: 70, note: '-Grey leaves' },
];

const editableColumns: TableColumn<Plant>[] = [
  { id: 'name', header: 'Name', allowsEditing: true, allowsSorting: true },
  { id: 'family', header: 'Family', allowsEditing: true },
  {
    id: 'height',
    header: 'Height (cm)',
    align: 'end',
    allowsEditing: true,
    allowsSorting: true,
    validateValue: (value) => (typeof value === 'number' && value > 0 ? null : 'Above zero'),
  },
];

function applyEdits(rows: readonly Plant[], edits: readonly TableCellEdit<Plant>[]): Plant[] {
  return rows.map((row) =>
    edits
      .filter((edit) => edit.row.id === row.id)
      .reduce((next, edit) => Object.assign(next, { [edit.columnId]: edit.value }), { ...row }),
  );
}

/**
 * Undo and redo: cell edits each undo as one step, from the
 * buttons or Control+Z on the grid. A height changed elsewhere is never overwritten, and a height
 * above 500, which the host refuses, is never kept or undone to.
 */
export function EditHistory() {
  const [rows, setRows] = useState(plants.slice(0, 4));
  // The initial data has no numeric revision until its first reload.
  const [generation, setGeneration] = useState(Number.NaN);
  const [isRecording, setRecording] = useState(true);
  const history = useTableEditHistory({ limit: 20, resetKey: generation });
  const [last, setLast] = useState('none');
  const apply = (edits: readonly TableCellEdit<Plant>[]) => {
    const cells = edits.map((edit) => `${String(edit.row.id)}.${edit.columnId}`).join(' ');
    if (edits.some(({ value }) => typeof value === 'number' && value > 500)) {
      setLast(`refused ${cells}`);
      return false;
    }
    setLast(cells);
    setRows((current) => applyEdits(current, edits));
    return true;
  };
  return (
    <div data-lab="edit-history">
      <Checkbox isSelected={isRecording} onChange={setRecording}>
        Record edits
      </Checkbox>
      <Button isDisabled={!isRecording || !history.canUndo} onPress={history.undo}>
        Undo
      </Button>
      <Button isDisabled={!isRecording || !history.canRedo} onPress={history.redo}>
        Redo
      </Button>
      <Button
        onPress={() =>
          setRows((current) =>
            current.map((row) => (row.id === 'basil' ? { ...row, height: row.height + 1 } : row)),
          )
        }
      >
        Grow Basil elsewhere
      </Button>
      <Button
        onPress={() => {
          setRows(plants.slice(0, 4));
          setGeneration((value) => (Number.isNaN(value) ? 1 : value + 1));
        }}
      >
        Reload the plants
      </Button>
      <Table
        aria-label="Plants with undo"
        rows={rows}
        columns={editableColumns}
        selectionMode="multiple"
        editHistory={isRecording ? history : undefined}
        onCellsChange={apply}
      />
      <LabOutput name="history-last">{last}</LabOutput>
    </div>
  );
}

const beds = Array.from({ length: 14 }, (_, index) => ({
  id: `bed-${index + 1}`,
  name: `Bed ${index + 1}`,
  family: ['Mint', 'Onion', 'Carrot'][index % 3] ?? 'Mint',
  height: 20 + ((index * 37) % 130),
  note: index % 4 === 0 ? 'Needs water' : '',
}));

const bedColumns: TableColumn<Plant>[] = [
  {
    id: 'name',
    header: 'Name',
    allowsSorting: true,
    allowsEditing: true,
    pin: 'start',
    renderFooter: () => 'All beds',
  },
  { id: 'family', header: 'Family', allowsSorting: true, width: 160 },
  {
    id: 'height',
    header: 'Height (cm)',
    align: 'end',
    allowsSorting: true,
    width: 140,
    renderFooter: (rows) => `${rows.length} beds`,
  },
  { id: 'note', header: 'Note', width: 220 },
];

/** Moves `id` to an edge of the pinned rows, or out of them for `none`. */
function pinRow(pinned: TablePinnedRows, id: string, edge: 'top' | 'bottom' | 'none') {
  const top = (pinned.top ?? []).filter((key) => key !== id);
  const bottom = (pinned.bottom ?? []).filter((key) => key !== id);
  if (edge === 'top') return { top: [...top, id], bottom };
  return edge === 'bottom' ? { top, bottom: [...bottom, id] } : { top, bottom };
}

/**
 * Pinned rows: rows stay at the top or the bottom of a scrolling body, on every page, outside the
 * filter and the sort; each row's menu pins or unpins it.
 */
export function PinnedRows() {
  const [rows, setRows] = useState<readonly Plant[]>(beds);
  const [pinned, setPinned] = useState<TablePinnedRows>({ top: ['bed-3'], bottom: ['bed-14'] });
  return (
    <div data-lab="pinned-rows">
      <div style={{ height: 300 }}>
        <Table
          aria-label="Beds with pinned rows"
          rows={rows}
          columns={bedColumns}
          pinnedRows={pinned}
          stickyHeader
          isFilterable
          selectionMode="multiple"
          onCellsChange={(edits) => setRows((current) => applyEdits(current, edits))}
          actionsColumnWidth={52}
          renderRowActions={(row) => (
            <DropdownMenu
              iconOnly
              size="sm"
              label={`Pin ${row.name}`}
              items={[
                { id: 'top', label: 'Pin to top' },
                { id: 'bottom', label: 'Pin to bottom' },
                { id: 'none', label: 'Unpin' },
              ]}
              onAction={(key) =>
                setPinned((current) =>
                  pinRow(
                    current,
                    row.id,
                    key === 'none' ? 'none' : key === 'bottom' ? 'bottom' : 'top',
                  ),
                )
              }
            />
          )}
        />
      </div>
      <LabOutput name="pinned-rows">
        {`top ${(pinned.top ?? []).join(', ') || 'none'}; bottom ${(pinned.bottom ?? []).join(', ') || 'none'}`}
      </LabOutput>
    </div>
  );
}

// F8 lets the host refresh a value or deliver a saved callback without moving focus.
export function RefreshEditing() {
  const [rows, setRows] = useState(plants.slice(0, 1));
  const [last, setLast] = useState('No writes');
  const [pending, setPending] = useState<() => void>();
  const columns: TableColumn<Plant>[] = [
    { id: 'name', header: 'Name' },
    { id: 'height', header: 'Height (cm)', allowsEditing: true },
    {
      id: 'family',
      header: 'Family',
      allowsEditing: true,
      renderEditor: (_row, editor) => (
        <Button
          autoFocus
          onPress={() => {
            setPending(() => () => editor.commit('Other'));
            editor.cancel();
          }}
        >
          Queue edit and close
        </Button>
      ),
    },
  ];
  return (
    <div
      data-lab="refresh-editing"
      onKeyDownCapture={(event) => {
        if (event.key !== 'F8') return;
        event.preventDefault();
        if (pending) {
          pending();
          setPending(undefined);
        } else {
          setRows((current) => current.map((row) => ({ ...row, height: row.height + 1 })));
        }
      }}
    >
      <Table
        aria-label="Plant updates"
        rows={rows}
        columns={columns}
        onCellsChange={(edits) => {
          setRows((current) => applyEdits(current, edits));
          setLast('Wrote ' + edits.map((edit) => String(edit.value)).join(', '));
        }}
      />
      <output>
        {last} ·{' '}
        {pending ? 'F8 delivers the closed editor’s callback' : 'F8 increases the host height'}
      </output>
    </div>
  );
}
