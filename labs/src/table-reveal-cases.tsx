// The table handle reveals regular and pinned rows in virtualized and right-to-left tables.

import { useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  Table,
  type TableColumn,
  type TableHandle,
  type TableRevealOptions,
} from '../../src/components/table/index.js';
import type { CollectionRevealResult, Key } from '../../src/core/index.js';
import { LabOutput } from './lab-output.js';

interface Stop {
  id: string;
  name: string;
  zone: string;
  note: string;
  stops?: Stop[];
}

const stops: Stop[] = Array.from({ length: 300 }, (_, index) => ({
  id: `stop-${index + 1}`,
  name: `Stop ${index + 1}`,
  zone: `Zone ${(index % 6) + 1}`,
  note: index % 2 ? 'Sheltered' : 'Open platform',
  stops:
    index === 0 ? [{ id: 'stop-1a', name: 'Stop 1A', zone: 'Zone 1', note: 'Annex' }] : undefined,
}));

const columns: TableColumn<Stop>[] = [
  { id: 'name', header: 'Name', width: 160 },
  { id: 'zone', header: 'Zone', width: 120 },
  { id: 'note', header: 'Note', width: 200 },
];

const wideColumns: TableColumn<Stop>[] = [
  { id: 'name', header: 'Name', width: 140, pin: 'start' },
  { id: 'zone', header: 'Zone', width: 260 },
  { id: 'note', header: 'Note', width: 320 },
];

const describe = (result: CollectionRevealResult) =>
  result.found ? 'found' : `not found (${result.reason})`;

/** Buttons that reveal or focus one row through a table's handle, and the last result. */
function RevealControls({
  name,
  actions,
}: {
  name: string;
  actions: { label: string; run: () => Promise<CollectionRevealResult> }[];
}) {
  const [result, setResult] = useState('none');
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {actions.map((action) => (
          <Button
            key={action.label}
            onPress={() => {
              void action.run().then((next) => setResult(describe(next)));
            }}
          >
            {action.label}
          </Button>
        ))}
      </div>
      <LabOutput name={name}>{result}</LabOutput>
    </>
  );
}

/** The handle's calls, which read the table's handle once pressed. */
function useHandleCalls(handleRef: { current: TableHandle | null }) {
  return (method: 'revealKey' | 'focusKey', key: Key, options?: TableRevealOptions) => () =>
    handleRef.current?.[method](key, options) ??
    Promise.resolve<CollectionRevealResult>({ found: false, reason: 'unmounted' });
}

/**
 * A virtualized table of 300 stops and a right-to-left table with a pinned column: reveal a row
 * far below without moving focus, focus one cell, and see the reasons for a row under a collapsed
 * parent and an id no row has.
 */
export function RevealRows() {
  const handleRef = useRef<TableHandle>(null);
  const wideRef = useRef<TableHandle>(null);
  const call = useHandleCalls(handleRef);
  const callWide = useHandleCalls(wideRef);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <RevealControls
        name="Reveal result"
        actions={[
          { label: 'Reveal stop 250', run: call('revealKey', 'stop-250') },
          {
            label: 'Focus the note of stop 280',
            run: call('focusKey', 'stop-280', { columnId: 'note' }),
          },
          { label: 'Reveal stop 1A', run: call('revealKey', 'stop-1a') },
          { label: 'Reveal stop 999', run: call('revealKey', 'stop-999') },
          { label: 'Reveal pinned stop 300', run: call('revealKey', 'stop-300') },
        ]}
      />
      <div data-lab="reveal-virtualized" style={{ height: 240 }}>
        <Table
          aria-label="Stops"
          rows={stops}
          columns={columns}
          getChildRows={(stop) => stop.stops}
          pinnedRows={{ bottom: ['stop-300'] }}
          virtualized
          rowHeight={32}
          size="sm"
          handleRef={handleRef}
        />
      </div>
      <RevealControls
        name="Right-to-left reveal result"
        actions={[
          {
            label: 'Focus the note of stop 40',
            run: callWide('focusKey', 'stop-40', { columnId: 'note' }),
          },
        ]}
      />
      <div data-lab="reveal-rtl" dir="rtl" style={{ width: 360, height: 200, overflow: 'auto' }}>
        <Table
          aria-label="Stops, right to left"
          rows={stops.slice(0, 60)}
          columns={wideColumns}
          pinnedRows={{ top: ['stop-40'] }}
          size="sm"
          handleRef={wideRef}
        />
      </div>
    </div>
  );
}

/**
 * 101 stops in a bounded box, virtualizing by itself: scroll to the end, remove a stop so the
 * table draws every row again, then reveal the first stop.
 */
export function RevealAcrossThreshold() {
  const handleRef = useRef<TableHandle>(null);
  const [count, setCount] = useState(101);
  const call = useHandleCalls(handleRef);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button onPress={() => setCount((current) => (current === 101 ? 100 : 101))}>
          {count === 101 ? 'Remove stop 101' : 'Add stop 101'}
        </Button>
      </div>
      <RevealControls
        name="Threshold reveal result"
        actions={[{ label: 'Reveal the first stop', run: call('revealKey', 'stop-1') }]}
      />
      <div data-lab="reveal-threshold" style={{ height: 240 }}>
        <Table
          aria-label={`Stops, ${count}`}
          rows={stops.slice(0, count)}
          columns={columns}
          rowHeight={32}
          size="sm"
          handleRef={handleRef}
        />
      </div>
    </div>
  );
}

/** A detail table can use the same stop id as its containing table. */
export function RevealWithNestedTable() {
  const handleRef = useRef<TableHandle>(null);
  const call = useHandleCalls(handleRef);
  return (
    <div data-lab="reveal-nested-table" style={{ display: 'grid', gap: 12 }}>
      <RevealControls
        name="Nested table reveal result"
        actions={[{ label: 'Focus the main stop 2', run: call('focusKey', 'stop-2') }]}
      />
      <Table
        aria-label="Main stops"
        rows={stops.slice(0, 3)}
        columns={columns}
        handleRef={handleRef}
        defaultExpandedKeys={['stop-1']}
        renderRowDetail={(stop) =>
          stop.id === 'stop-1' ? (
            <Table
              aria-label="Related stops"
              rows={[{ id: 'stop-2', name: 'Related stop 2', zone: 'Zone 2', note: 'Annex' }]}
              columns={columns}
              size="sm"
            />
          ) : null
        }
      />
    </div>
  );
}
