import { useState } from 'react';
import { Announcer } from '../../src/components/announcer/announcer.js';
import {
  TransferList,
  type TransferListItem,
} from '../../src/components/transfer-list/transfer-list.js';
import {
  CalendarGlyph,
  ClockGlyph,
  DocumentGlyph,
  EditGlyph,
  FilterGlyph,
  InfoGlyph,
  StarGlyph,
  UsersGlyph,
} from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { LabOutput } from './lab-output.js';

const columns: TransferListItem[] = [
  { id: 'name', label: 'Name', icon: EditGlyph },
  { id: 'owner', label: 'Owner', description: 'Person responsible', icon: UsersGlyph },
  { id: 'status', label: 'Status', icon: InfoGlyph },
  { id: 'due', label: 'Due date', icon: CalendarGlyph },
  { id: 'created', label: 'Created', icon: ClockGlyph },
  { id: 'priority', label: 'Priority', icon: StarGlyph },
  { id: 'tags', label: 'Tags', icon: FilterGlyph },
  { id: 'size', label: 'Size', description: 'In bytes', icon: DocumentGlyph },
];

const cities: TransferListItem[] = [
  'Lisbon',
  'Oslo',
  'Quito',
  'Lima',
  'Malmö',
  'Dakar',
  'Hanoi',
  'Perth',
  'Cairo',
  'Bogotá',
].map((label) => ({ id: label.toLowerCase(), label }));

const states = ['resting', 'chosen', 'reorderable', 'disabled items', 'disabled', 'empty'] as const;

function StateSample({ state }: { state: (typeof states)[number] }) {
  return (
    <TransferList
      aria-label={`Cities, ${state}`}
      items={state === 'empty' ? [] : cities.slice(0, 5)}
      defaultValue={state === 'resting' || state === 'empty' ? [] : ['oslo', 'lima']}
      allowsReordering={state === 'reorderable'}
      disabledKeys={state === 'disabled items' ? ['quito', 'lima'] : undefined}
      isDisabled={state === 'disabled'}
    />
  );
}

function ReportColumns() {
  const [fixedColumns] = useState(() => ['size'].values());
  const [value, setValue] = useState<Key[]>(['name', 'status']);
  return (
    <>
      <TransferList
        aria-label="Report columns"
        items={columns}
        value={value}
        onChange={setValue}
        availableLabel="Hidden columns"
        chosenLabel="Shown columns"
        disabledKeys={fixedColumns}
        allowsReordering
        data-lab-field="columns"
      />
      <LabOutput name="columns">{value.join(', ') || 'none'}</LabOutput>
    </>
  );
}

function Itinerary() {
  const [value, setValue] = useState<Key[]>([]);
  return (
    <>
      <TransferList
        aria-label="Itinerary"
        items={cities}
        value={value}
        onChange={setValue}
        data-lab-field="itinerary"
      />
      <LabOutput name="itinerary">{value.join(', ') || 'none'}</LabOutput>
    </>
  );
}

const manyItems: TransferListItem[] = Array.from({ length: 5000 }, (_, index) => ({
  id: index + 1,
  label: `Record ${String(index + 1).padStart(4, '0')}`,
}));

function ManyRecords() {
  const [value, setValue] = useState<Key[]>([]);
  return (
    <>
      <TransferList
        aria-label="Records"
        items={manyItems}
        value={value}
        onChange={setValue}
        rowHeight={40}
        allowsReordering
        data-lab-field="records"
      />
      <LabOutput name="records">{`${value.length} chosen`}</LabOutput>
    </>
  );
}

// Each move is read out through the announcer around the page (UIC-TRANSFER-LIST-2.7).
mountLab(
  <Announcer>
    <LabSection
      title="States"
      description="Nothing chosen, some chosen, a reorderable chosen side, disabled items, a disabled list and no items."
    >
      <StateMatrix
        // One state a row, so each list has the width it is used at.
        axes={{ state: states, list: ['both sides'] }}
        render={({ state }) => <StateSample state={state} />}
      />
    </LabSection>
    <LabSection
      title="Ordered columns"
      description="Choose the columns a report shows and their order: move with the buttons, a double click or Enter, then reorder with Move up and Move down or by dragging. Size cannot be moved."
    >
      <ReportColumns />
    </LabSection>
    <LabSection
      title="Filtering and moving all"
      description="Every word must match, ignoring case and accents. Filter for LI, then focus a row and press Ctrl+A or Cmd+A. Clear the filter and Move selected still moves just Lisbon and Lima."
    >
      <Itinerary />
    </LabSection>
    <LabSection
      title="Virtualized sides"
      description="5,000 records: a side of more than a hundred virtualizes by itself, rendering only the rows in view and scrolling on its own, while filtering, Ctrl+A and Move all reach every shown record."
    >
      <ManyRecords />
    </LabSection>
  </Announcer>,
);
