import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  RelationMatrix,
  type RelationMatrixAxisAction,
  type RelationMatrixAxisOperation,
  type RelationMatrixCell,
  type RelationMatrixItem,
  type RelationMatrixKind,
  type RelationMatrixMenuIcons,
  type RelationMatrixRelation,
  setRelation,
  toggleRelation,
} from '../../src/components/relation-matrix/index.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/index.js';
import { CloseGlyph, DeleteGlyph, PlusGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';

const requirements: RelationMatrixItem[] = [
  { id: 'req-1', label: 'Requirement 1: Sign in with a passkey' },
  { id: 'req-2', label: 'Requirement 2: Reset a forgotten password' },
  { id: 'req-3', label: 'Requirement 3: Lock the account after five failures' },
  { id: 'req-4', label: 'Requirement 4: Show the last sign-in time' },
  { id: 'req-5', label: 'Requirement 5: Export the audit trail' },
];

const tests: RelationMatrixItem[] = [
  { id: 'test-1', label: 'Test 1: Passkey happy path' },
  { id: 'test-2', label: 'Test 2: Expired reset link' },
  { id: 'test-3', label: 'Test 3: Five wrong passwords' },
  { id: 'test-4', label: 'Test 4: Sign-in banner' },
  { id: 'test-5', label: 'Test 5: Load test of the sign-in page' },
];

const kinds: RelationMatrixKind[] = [
  { id: 'verifies', label: 'Verifies', tone: 'success' },
  { id: 'partial', label: 'Partly verifies', tone: 'warning' },
  { id: 'blocked', label: 'Blocked', tone: 'danger', glyph: CloseGlyph },
];

const traces: RelationMatrixRelation[] = [
  { row: 'req-1', column: 'test-1', kind: 'verifies' },
  { row: 'req-1', column: 'test-5', kind: 'partial' },
  { row: 'req-2', column: 'test-2', kind: 'verifies' },
  { row: 'req-3', column: 'test-3', kind: 'blocked' },
  { row: 'req-4', column: 'test-4', kind: 'verifies' },
];

const small = {
  rows: requirements.slice(0, 4),
  columns: tests.slice(0, 4),
  relations: traces.filter((relation) => relation.row !== 'req-4' && relation.column !== 'test-4'),
};

const kindOptions = kinds.map((kind) => ({ id: kind.id, label: kind.label }));

function TypedRelations() {
  const [relations, setRelations] = useState<RelationMatrixRelation[]>([{ row: 1, column: '1' }]);
  return (
    <RelationMatrix
      aria-label="Distinct relation keys"
      rows={[
        { id: 1, label: 'Numeric row' },
        { id: '1', label: 'Text row' },
      ]}
      columns={[
        { id: 1, label: 'Numeric column' },
        { id: '1', label: 'Text column' },
      ]}
      relations={relations}
      columnLabels="truncated"
      onCellAction={(cell) => setRelations((current) => toggleRelation(current, cell))}
      onRelationChange={(cell) => setRelations((current) => setRelation(current, cell))}
    />
  );
}

function describeAction(cell: RelationMatrixCell, kind: string): string {
  const row = requirements.find((item) => item.id === cell.row)?.label.split(':')[0];
  const column = tests.find((item) => item.id === cell.column)?.label.split(':')[0];
  return cell.relation ? `Removed ${row} × ${column}` : `Added ${row} × ${column} (${kind})`;
}

function TraceabilityMatrix() {
  const [relations, setRelations] = useState(traces);
  const [kind, setKind] = useState('verifies');
  const [output, setOutput] = useState('No change yet');
  return (
    <div data-lab-demo="traceability">
      <SegmentedChoice
        aria-label="Kind of new relations"
        options={kindOptions}
        value={kind}
        onChange={(value) => setKind(value ?? 'verifies')}
      />
      <RelationMatrix
        aria-label="Requirements by test"
        rows={requirements}
        columns={tests}
        relations={relations}
        kinds={kinds}
        rowsLabel="Requirements"
        onCellAction={(cell) => {
          setOutput(describeAction(cell, kind));
          setRelations(toggleRelation(relations, { ...cell, kind }));
        }}
      />
      <output data-lab-output>{output}</output>
    </div>
  );
}

/** The requirements with the fewest relations first, keeping the listed order between equals. */
function sortByCoverage(relations: readonly RelationMatrixRelation[]): RelationMatrixItem[] {
  const count = (row: RelationMatrixItem) =>
    relations.filter((relation) => relation.row === row.id).length;
  return [...requirements].sort((a, b) => count(a) - count(b));
}

/** Rows that reorder as relations change, while focus stays on the cell the reader acted on. */
function CoverageSortedMatrix() {
  const [relations, setRelations] = useState(traces);
  const [output, setOutput] = useState('No change yet');
  return (
    <div data-lab-demo="sorted">
      <RelationMatrix
        aria-label="Least covered requirements first"
        rows={sortByCoverage(relations)}
        columns={tests}
        relations={relations}
        kinds={kinds}
        rowsLabel="Requirements"
        onCellAction={(cell) => {
          setOutput(describeAction(cell, 'verifies'));
          setRelations((current) => toggleRelation(current, { ...cell, kind: 'verifies' }));
        }}
        onRelationChange={(cell) => setRelations((current) => setRelation(current, cell))}
      />
      <output data-lab-output>{output}</output>
    </div>
  );
}

/** A matrix mounted before its data loads: its first cell keeps its row as the rows reorder. */
function ArrivingMatrix() {
  const [rows, setRows] = useState<RelationMatrixItem[]>([]);
  const [output, setOutput] = useState('No action yet');
  return (
    <div data-lab-demo="arriving">
      <button type="button" onClick={() => setRows(requirements.slice(0, 3))}>
        Load the data
      </button>{' '}
      <button type="button" onClick={() => setRows((current) => [...current].reverse())}>
        Reverse the rows
      </button>
      <RelationMatrix
        aria-label="Matrix that loads later"
        rows={rows}
        columns={rows.length > 0 ? tests.slice(0, 3) : []}
        relations={traces}
        kinds={kinds}
        onCellAction={(cell) => setOutput(describeAction(cell, 'verifies'))}
      />
      <output data-lab-output>{output}</output>
    </div>
  );
}

/** `items` with an axis action applied; a new item comes from `create`. */
function applyAxisAction(
  items: readonly RelationMatrixItem[],
  action: RelationMatrixAxisAction,
  create: () => RelationMatrixItem,
): RelationMatrixItem[] {
  const at = items.findIndex((item) => item.id === action.item);
  const next = [...items];
  if (at < 0) return next;
  if (action.action === 'remove') next.splice(at, 1);
  else if (action.action === 'insert-before') next.splice(at, 0, create());
  else if (action.action === 'insert-after') next.splice(at + 1, 0, create());
  else {
    const to = action.action === 'move-before' ? at - 1 : at + 1;
    const [moved] = next.splice(at, 1);
    if (moved) next.splice(to, 0, moved);
  }
  return next;
}

/** Right-click a cell or header, or press Shift+F10 on it: every edit changes the matrix. */
function EditableMatrix({
  demo = 'editable',
  menuIcons,
  axisActions,
}: {
  demo?: string;
  menuIcons?: RelationMatrixMenuIcons;
  axisActions?: readonly RelationMatrixAxisOperation[];
}) {
  const [rows, setRows] = useState(requirements.slice(0, 4));
  const [columns, setColumns] = useState(tests.slice(0, 4));
  const [relations, setRelations] = useState(traces);
  const [created, setCreated] = useState(0);
  const [output, setOutput] = useState('No change yet');
  const onAxisAction = (action: RelationMatrixAxisAction) => {
    const number = created + 1;
    const isRow = action.axis === 'row';
    const create = () => ({
      id: `${action.axis}-new-${number}`,
      label: isRow ? `New requirement ${number}` : `New test ${number}`,
    });
    if (action.action.startsWith('insert')) setCreated(number);
    if (isRow) setRows(applyAxisAction(rows, action, create));
    else setColumns(applyAxisAction(columns, action, create));
    // A removed item takes its relations with it.
    if (action.action === 'remove') {
      setRelations(
        relations.filter((relation) => (isRow ? relation.row : relation.column) !== action.item),
      );
    }
    setOutput(`${action.axis} ${String(action.item)}: ${action.action}`);
  };
  return (
    <div data-lab-demo={demo}>
      <RelationMatrix
        aria-label={
          menuIcons ? 'Requirements by test with menu icons' : 'Editable requirements by test'
        }
        menuIcons={menuIcons}
        rows={rows}
        columns={columns}
        relations={relations}
        kinds={kinds}
        rowsLabel="Requirements"
        onRelationChange={(cell) => {
          setRelations(setRelation(relations, cell));
          setOutput(
            `${String(cell.row)} × ${String(cell.column)}: ${cell.relation?.kind ?? 'removed'}`,
          );
        }}
        onAxisAction={onAxisAction}
        axisActions={axisActions}
      />
      <output data-lab-output>{output}</output>
    </div>
  );
}

const rowCount = 2000;
const columnCount = 400;
const manyRows: RelationMatrixItem[] = Array.from({ length: rowCount }, (_, index) => ({
  id: `row-${index + 1}`,
  label: `Requirement ${index + 1}`,
}));
const manyColumns: RelationMatrixItem[] = Array.from({ length: columnCount }, (_, index) => ({
  id: `column-${index + 1}`,
  label: `Test ${index + 1}`,
}));
const manyRelations: RelationMatrixRelation[] = manyRows.flatMap((row, rowIndex) =>
  rowIndex % 9 === 4
    ? []
    : [0, 1].map((step) => ({
        row: row.id,
        column: `column-${((rowIndex * 7 + step * 13) % columnCount) + 1}`,
        kind: step === 0 ? 'verifies' : 'partial',
      })),
);

const rowHeights = { '32': 32, '48': 48 } as const;

type RowHeightChoice = keyof typeof rowHeights;

const isRowHeight = (value: unknown): value is RowHeightChoice =>
  typeof value === 'string' && Object.hasOwn(rowHeights, value);

function LargeMatrix() {
  const [relations, setRelations] = useState(manyRelations);
  const [height, setHeight] = useState<RowHeightChoice>('32');
  return (
    <div data-lab-demo="large">
      <SegmentedChoice
        aria-label="Row height"
        size="sm"
        sizing="content"
        options={[
          { id: '32', label: '32 pixels (default)' },
          { id: '48', label: '48 pixels' },
        ]}
        value={height}
        onChange={(value) => {
          if (isRowHeight(value)) setHeight(value);
        }}
      />
      <RelationMatrix
        rowHeight={rowHeights[height]}
        aria-label="Large matrix"
        rows={manyRows}
        columns={manyColumns}
        relations={relations}
        onRelationChange={(cell) => setRelations((current) => setRelation(current, cell))}
        kinds={kinds}
        columnLabels="truncated"
        columnWidth={72}
      />
    </div>
  );
}

/** The header actions each subset offers. */
const axisSubsets = {
  all: { label: 'All (default)', actions: undefined },
  move: { label: 'Move only', actions: ['move'] },
  edit: { label: 'Insert and remove', actions: ['insert', 'remove'] },
  none: { label: 'None', actions: [] },
} as const satisfies Record<
  string,
  { label: string; actions: readonly RelationMatrixAxisOperation[] | undefined }
>;

type AxisSubset = keyof typeof axisSubsets;

const isAxisSubset = (value: unknown): value is AxisSubset =>
  typeof value === 'string' && Object.hasOwn(axisSubsets, value);

/** The editable matrix with only some header actions offered. */
function AxisActionSubsets() {
  const [subset, setSubset] = useState<AxisSubset>('move');
  return (
    <div data-lab-demo="axis-subsets">
      <SegmentedChoice
        aria-label="Header actions"
        size="sm"
        sizing="content"
        options={Object.entries(axisSubsets).map(([value, { label }]) => ({ id: value, label }))}
        value={subset}
        onChange={(value) => {
          if (isAxisSubset(value)) setSubset(value);
        }}
      />
      <EditableMatrix
        key={subset}
        demo={`axis-${subset}`}
        axisActions={axisSubsets[subset].actions}
      />
    </div>
  );
}

function SwitchedMatrix() {
  const [virtualized, setVirtualized] = useState(false);
  const rows = manyRows.slice(0, 100);
  const columns = manyColumns.slice(0, 100);
  const columnIds = new Set(columns.map((column) => column.id));
  return (
    <div data-lab-demo="switched">
      <p>
        <Button size="sm" variant="secondary" onPress={() => setVirtualized((on) => !on)}>
          {virtualized ? 'Render every row and column' : 'Window rows and columns'}
        </Button>
      </p>
      <RelationMatrix
        aria-label="Switched matrix"
        rows={rows}
        columns={columns}
        relations={manyRelations.filter(
          (relation) =>
            columnIds.has(String(relation.column)) && rows.some((row) => row.id === relation.row),
        )}
        kinds={kinds}
        columnLabels="truncated"
        columnWidth={72}
        virtualized={virtualized}
      />
    </div>
  );
}

/**
 * A hundred and one requirements whose row headers the page makes 48 pixels tall: windowing
 * starts by itself and takes the drawn row height, so rows never overlap.
 */
function TallAutomaticMatrix() {
  const rows = manyRows.slice(0, 101);
  const columns = manyColumns.slice(0, 12);
  const columnIds = new Set(columns.map((column) => column.id));
  return (
    <div data-lab-demo="tall-automatic">
      <style>
        {'[data-lab-demo="tall-automatic"] .ui-relation-matrix__row-header { min-height: 48px; }'}
      </style>
      <RelationMatrix
        aria-label="Tall rows, windowed by itself"
        rows={rows}
        columns={columns}
        relations={manyRelations.filter(
          (relation) =>
            columnIds.has(String(relation.column)) && rows.some((row) => row.id === relation.row),
        )}
        kinds={kinds}
        columnLabels="truncated"
      />
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="States"
      description="Rotated and cut column labels, with and without cell actions. Requirement 4 and Test 4 have no relation: their headers count none and are marked uncovered. Keys consumed by an input method leave the cell and its relation alone."
    >
      <StateMatrix
        axes={{ cells: ['read only', 'actionable'], labels: ['rotated', 'truncated'] }}
        render={({ cells, labels }) => (
          <RelationMatrix
            aria-label={`Coverage, ${labels}, ${cells}`}
            rows={small.rows}
            columns={small.columns}
            relations={small.relations}
            kinds={kinds}
            columnLabels={labels}
            onCellAction={cells === 'actionable' ? () => {} : undefined}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Right to left"
      description="In a right-to-left page the uncovered marks run down the start edge of Requirement 4 and Test 4, on the right."
    >
      <div dir="rtl" data-lab-demo="rtl">
        <RelationMatrix
          aria-label="Coverage, right to left"
          rows={small.rows}
          columns={small.columns}
          relations={small.relations}
          kinds={kinds}
        />
      </div>
    </LabSection>
    <LabSection
      title="Traceability"
      description="Press a cell, or move to it with the arrow keys and press Enter or Space, to add a relation of the chosen kind or remove one. Home, End, PageUp and PageDown move further; Control+Home and Control+End reach the corners. Tab leaves the grid from the focused cell; typing does not jump to a row, and nothing is selected."
    >
      <TraceabilityMatrix />
    </LabSection>
    <LabSection
      title="Editing with menus"
      description="Right-click a cell, or move to it and press Shift+F10 or the Context Menu key, to set its relation to Verifies, Partly verifies or Blocked (drawn with a cross) or remove it. A row or column header's menu moves it, inserts a new one beside it or removes it with its relations; moves are unavailable at the ends. The counts follow every edit."
    >
      <EditableMatrix />
    </LabSection>
    <LabSection
      title="Header action subsets"
      description="axisActions limits what a row or column header's menu offers: Move only keeps the moves, Insert and remove keeps the inserts and Remove, and None leaves the headers without a menu. Each change shows in the line under the matrix, which starts afresh with each subset."
    >
      <AxisActionSubsets />
    </LabSection>
    <LabSection
      title="Menu icons"
      description="The same menus with host icons: the header menus draw a plus for the inserts and a cross for Remove, the moves stay without icons, and a cell's Remove relation takes the delete icon beside the kinds' own marks. Every action still edits the matrix."
    >
      <EditableMatrix
        demo="editable-icons"
        menuIcons={{
          'insert-before': PlusGlyph,
          'insert-after': PlusGlyph,
          remove: CloseGlyph,
          'remove-relation': DeleteGlyph,
        }}
      />
    </LabSection>
    <LabSection
      title="Rows sorted by coverage"
      description="Requirements with the fewest relations come first, so adding or removing a relation can move its row. Focus and Enter stay with the cell you acted on as its row moves, and a cell's context menu keeps acting on its own row after the rows reorder."
    >
      <CoverageSortedMatrix />
    </LabSection>
    <LabSection
      title="Data that arrives"
      description="The matrix mounts with no rows or columns: the header row alone, with no empty body. Load the data, reverse the rows, then Tab into the grid and press Enter: the first cell still belongs to Requirement 1."
    >
      <ArrivingMatrix />
    </LabSection>
    <LabSection
      title="Large matrix"
      description="Two thousand requirements against four hundred tests, windowed on both axes by itself, since each axis has more than a hundred: only the rows and columns in view render. Every ninth requirement is uncovered. Row height switches the windowed rows between the 32 pixel default and 48 pixels: headers and cells stay in line as you scroll and move with the arrow keys. A cell's context menu edits its relation anywhere in the matrix."
    >
      <LargeMatrix />
    </LabSection>
    <LabSection
      title="Tall rows, windowed by itself"
      description="A hundred and one requirements, so the matrix windows its rows by itself, with row headers the page styles 48 pixels tall and no rowHeight: the windowed rows take the height of the first drawn row header and stay in line."
    >
      <TallAutomaticMatrix />
    </LabSection>
    <LabSection
      title="Turning windowing on"
      description="A hundred requirements against a hundred tests. Scroll anywhere, then window the rows and columns: the cells in view stay drawn, from the same scroll position, and focus keeps its cell."
    >
      <SwitchedMatrix />
    </LabSection>
    <LabSection
      title="Distinct relation keys"
      description="Numeric and text keys identify separate rows and columns. Press a cell to toggle only its own relation, or set it from its context menu."
    >
      <TypedRelations />
    </LabSection>
  </>,
);
