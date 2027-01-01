import { useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import type { TableColumn, TableHandle } from '../../src/components/table/index.js';
import { Table } from '../../src/components/table/table.js';

interface Reading {
  id: string;
  name: string;
  site: string;
  low: number;
  high: number;
}

const sites = ['North', 'South', 'East', 'West'];
const readings: Reading[] = Array.from({ length: 2000 }, (_, index) => ({
  id: `reading-${index + 1}`,
  name: `Reading ${index + 1}`,
  site: sites[index % sites.length] ?? 'North',
  low: (index * 7) % 40,
  high: 40 + ((index * 13) % 60),
}));

const readingColumns: TableColumn<Reading>[] = [
  {
    id: 'name',
    header: 'Name',
    isRowHeader: true,
    allowsSorting: true,
    allowsResizing: true,
    filter: { type: 'set' },
    renderFooter: (rows) => `${rows.length} readings`,
  },
  { id: 'site', header: 'Site', allowsSorting: true, allowsResizing: true },
  {
    id: 'low',
    header: 'Low',
    align: 'end',
    allowsSorting: true,
    renderFooter: (rows) => String(Math.min(...rows.map((row) => row.low))),
  },
  {
    id: 'high',
    header: 'High',
    align: 'end',
    allowsSorting: true,
    renderFooter: (rows) => String(Math.max(...rows.map((row) => row.high))),
  },
];

/**
 * A virtualized table with a group header row over its columns and a summary row: the summary
 * stays in the document wherever the table scrolls, and the group row sits above the column headers.
 * The name column's filter lists 2,000 values, of which it shows ten and a search.
 */
export function VirtualGroupsAndSummary() {
  return (
    <div data-lab="virtualized-groups" style={{ height: 300 }}>
      <Table
        aria-label="Readings, virtualized"
        rows={readings}
        columns={readingColumns}
        columnGroups={[{ id: 'range', header: 'Range', columns: ['low', 'high'] }]}
        selectionMode="multiple"
        virtualized
        rowHeight={36}
      />
    </div>
  );
}

interface Note {
  id: string;
  title: string;
  note: string;
  size: number;
}

const words = 'a short note that wraps onto more lines when it runs long in a column'.split(' ');
const notes: Note[] = Array.from({ length: 1000 }, (_, index) => ({
  id: `note-${index + 1}`,
  title: `Note ${index + 1}`,
  // Every third note is one line; the others repeat the sentence one to four times.
  note:
    index % 3 === 0
      ? 'One line'
      : Array.from({ length: (index % 4) + 1 }, () => words.join(' ')).join(' '),
  size: (index * 17) % 900,
}));

const noteColumns: TableColumn<Note>[] = [
  {
    id: 'title',
    header: 'Title',
    width: 120,
    allowsResizing: true,
    renderFooter: (rows) => `${rows.length} notes`,
  },
  { id: 'note', header: 'Note', cellWrap: 'wrap', allowsResizing: true },
  { id: 'size', header: 'Size', align: 'end', width: 80 },
];

/**
 * A virtualized table measuring each row: one-line and wrapped notes and expandable details all
 * take their natural heights, and every row stays reachable by scrolling and from the keyboard.
 */
export function VirtualMeasuredRows() {
  const [isLong, setLong] = useState(false);
  const [isFixed, setFixed] = useState(false);
  const rows = isLong ? notes.map((row) => ({ ...row, note: `${row.note} ${row.note}` })) : notes;
  return (
    <div>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button size="sm" variant="secondary" onPress={() => setLong((current) => !current)}>
          {isLong ? 'Shorten the notes' : 'Lengthen the notes'}
        </Button>
        <Button size="sm" variant="secondary" onPress={() => setFixed((current) => !current)}>
          {isFixed ? 'Use measured rows' : 'Use fixed rows'}
        </Button>
      </div>
      <div data-lab="virtualized-measured" style={{ height: 320 }}>
        <Table
          aria-label="Notes, measured rows"
          rows={rows}
          columns={noteColumns}
          columnGroups={[{ id: 'content', header: 'Content', columns: ['note', 'size'] }]}
          renderRowDetail={(row) => (
            <p>{`${row.title} details. ${words.join(' ')}. ${words.join(' ')}.`}</p>
          )}
          virtualized
          rowHeight={isFixed ? 40 : 'auto'}
          estimatedRowHeight={40}
        />
      </div>
    </div>
  );
}

/**
 * 300 readings with no `virtualized` prop: the table virtualizes by itself and follows the page's
 * scroll. Pinning the Name column draws every row again, since a virtualized table pins nothing.
 */
export function AutomaticVirtualizing() {
  const [isPinned, setPinned] = useState(false);
  const handle = useRef<TableHandle>(null);
  const columns = readingColumns.map((column) =>
    column.id === 'name' && isPinned ? { ...column, pin: 'start' as const } : column,
  );
  return (
    <div data-lab="auto-virtualized">
      <Button size="sm" variant="secondary" onPress={() => setPinned((current) => !current)}>
        {isPinned ? 'Unpin the Name column' : 'Pin the Name column'}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onPress={() => void handle.current?.focusKey('reading-250')}
      >
        Focus reading 250
      </Button>
      <Table
        aria-label="Readings, 300 rows"
        rows={readings.slice(0, 300)}
        columns={columns}
        handleRef={handle}
      />
    </div>
  );
}

/**
 * 150 readings with details, a tall cell and trailing content, and no `virtualized` prop or row
 * height: the table virtualizes by itself and measures its rows.
 */
export function AutomaticDetails() {
  const columns = readingColumns.map((column) =>
    column.id === 'name'
      ? {
          ...column,
          renderCell: (row: Reading) =>
            row.id === 'reading-3' ? (
              <span>
                {row.name}
                <br />
                checked twice
                <br />
                and signed
              </span>
            ) : (
              row.name
            ),
        }
      : column,
  );
  return (
    <div data-lab="auto-details" style={{ height: 320 }}>
      <Table
        aria-label="Readings with details"
        rows={readings.slice(0, 150)}
        columns={columns}
        renderRowDetail={(row) => <div style={{ height: 160 }}>Details of {row.name}</div>}
        trailingContent={<div style={{ height: 120 }}>End of the readings</div>}
      />
    </div>
  );
}

interface Folder {
  id: string;
  name: string;
  children?: Folder[];
}

const folders: Folder[] = [
  { id: 'draft', name: 'Draft' },
  {
    id: 'archive',
    name: 'Archive',
    children: [{ id: 'samples', name: 'Samples', children: readings.slice(0, 120) }],
  },
];

export function VirtualPages() {
  return (
    <div data-lab="virtual-pages" style={{ height: 320 }}>
      <Table
        aria-label="Folders by page"
        rows={folders}
        columns={[{ id: 'name', header: 'Folder or reading', allowsSorting: true }]}
        getChildRows={(row) => row.children}
        defaultExpandedKeys={['archive', 'samples']}
        pagination={{ pageSize: 1 }}
        serverRowCount={3}
        isFilterable
        selectionMode="multiple"
      />
    </div>
  );
}

interface LogLine {
  id: string;
  time: string;
  message: string;
}

const logLine = (index: number): LogLine => ({
  id: `line-${index}`,
  time: `12:${String(Math.floor(index / 60) % 60).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}`,
  message: `Step ${index + 1} finished`,
});

const logColumns: TableColumn<LogLine>[] = [
  { id: 'time', header: 'Time', width: 100 },
  { id: 'message', header: 'Message', isRowHeader: true },
];

/** A log that starts at its last line and follows added lines while the reader is at the end. */
export function StickToBottomLog() {
  const [lines, setLines] = useState(() =>
    Array.from({ length: 12 }, (_, index) => logLine(index)),
  );
  const add = (count: number) =>
    setLines((before) => [
      ...before,
      ...Array.from({ length: count }, (_, index) => logLine(before.length + index)),
    ]);
  return (
    <div data-lab="stick-to-bottom" style={{ display: 'grid', gap: 8, width: 420 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button onPress={() => add(1)}>Add a line</Button>
        <Button onPress={() => add(20)}>Add 20 lines</Button>
      </div>
      <div style={{ height: 220, display: 'flex', flexDirection: 'column' }}>
        <Table
          aria-label="Build log"
          rows={lines}
          columns={logColumns}
          size="sm"
          stickyHeader
          stickToBottom
        />
      </div>
    </div>
  );
}
