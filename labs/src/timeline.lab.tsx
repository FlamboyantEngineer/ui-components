import { type CSSProperties, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import {
  Timeline,
  type TimelineItem,
  type TimelineProps,
  type TimelineRow,
  type TimelineScale,
  type TimelineView,
} from '../../src/components/timeline/timeline.js';
import type { Key } from '../../src/core/props.js';
import { UiProvider } from '../../src/core/provider.js';
import { LabSection, mountLab, readChoice, StateMatrix } from './chrome/index.js';
import { requireDefined } from './require-defined.js';
import { LongPlanDemo } from './timeline-long-plan.js';
import { ControlledExpansion, RowHeightAndSelection } from './timeline-owned-cases.js';
import { RowPropertiesDemo } from './timeline-row-properties.js';
import { TaskEditingDemo } from './timeline-tasks.js';

/** The lab's clock: today is 11 March 2026 in UTC. */
const getNow = () => new Date('2026-03-11T12:00:00Z');

const smallRows: TimelineRow[] = [
  { id: 1, label: 'Preparation' },
  { id: '1', label: 'Cooking' },
];

const smallItems: TimelineItem[] = [
  {
    id: 2,
    rowId: 1,
    label: 'Shopping',
    start: '2026-03-02',
    end: '2026-03-06',
    progress: 1,
    tone: 'success',
  },
  {
    id: '2',
    rowId: 1,
    label: 'Chopping',
    start: '2026-03-09',
    end: '2026-03-13',
    progress: 0.5,
  },
  {
    id: 'stew',
    rowId: '1',
    label: 'Slow stew',
    start: '2026-03-12',
    end: '2026-03-25',
    tone: 'info',
  },
  { id: 'serve', rowId: '1', label: 'Dinner', start: '2026-03-27', kind: 'milestone' },
];

const smallDependencies = [
  { from: '2', to: 'stew' },
  { from: 'stew', to: 'serve' },
];

const ranges: Record<TimelineScale, { start: string; end: string }> = {
  day: { start: '2026-03-01', end: '2026-03-31' },
  week: { start: '2026-03-01', end: '2026-04-11' },
  month: { start: '2026-02-01', end: '2026-05-31' },
  quarter: { start: '2026-01-01', end: '2026-12-31' },
};

/** Items at and beyond the ends of March: cut where they cross, left out where they miss it. */
const edgeItems: TimelineItem[] = [
  { id: 'early', rowId: 1, label: 'Defrost', start: '2026-02-25', end: '2026-03-03' },
  { id: 'inside', rowId: 1, label: 'Shopping', start: '2026-03-09', end: '2026-03-12' },
  { id: 'outside', rowId: 1, label: 'Spring picnic', start: '2026-05-01', end: '2026-05-05' },
  { id: 'late', rowId: '1', label: 'Pickling', start: '2026-03-27', end: '2026-04-08' },
  { id: 'last', rowId: '1', label: 'Tasting', start: '2026-03-31', kind: 'milestone' },
];

const planRows: TimelineRow[] = [
  {
    id: 'planning',
    label: 'Planning',
    children: [
      { id: 'survey', label: 'Survey' },
      { id: 'budget', label: 'Budget' },
    ],
  },
  {
    id: 'build',
    label: 'Build',
    children: [
      { id: 'demolition', label: 'Demolition' },
      { id: 'plumbing', label: 'Plumbing' },
      { id: 'electrical', label: 'Electrical' },
      { id: 'cabinets', label: 'Cabinets' },
    ],
  },
  {
    id: 'finish',
    label: 'Finish',
    children: [
      { id: 'painting', label: 'Painting' },
      { id: 'handover', label: 'Handover' },
    ],
  },
];

const planItems: TimelineItem[] = [
  {
    id: 'measure',
    rowId: 'survey',
    label: 'Measure rooms',
    start: '2026-02-23',
    end: '2026-02-27',
    progress: 1,
    tone: 'success',
  },
  {
    id: 'quotes',
    rowId: 'budget',
    label: 'Collect quotes',
    start: '2026-03-02',
    end: '2026-03-10',
    progress: 0.6,
  },
  {
    id: 'approve',
    rowId: 'budget',
    label: 'Budget approved',
    start: '2026-03-12',
    kind: 'milestone',
    isReadOnly: true,
  },
  {
    id: 'strip',
    rowId: 'demolition',
    label: 'Strip kitchen',
    start: '2026-03-16',
    end: '2026-03-20',
    progress: 0.2,
  },
  {
    id: 'pipes',
    rowId: 'plumbing',
    label: 'New pipes',
    start: '2026-03-23',
    end: '2026-04-01',
    tone: 'info',
  },
  {
    id: 'wiring',
    rowId: 'electrical',
    label: 'Rewire',
    start: '2026-03-19',
    end: '2026-03-27',
    progress: 0.5,
    tone: 'warning',
  },
  { id: 'fit', rowId: 'cabinets', label: 'Fit cabinets', start: '2026-04-02', end: '2026-04-10' },
  { id: 'paint', rowId: 'painting', label: 'Paint walls', start: '2026-04-13', end: '2026-04-17' },
  {
    id: 'keys',
    rowId: 'handover',
    label: 'Hand over keys',
    start: '2026-04-20',
    kind: 'milestone',
    tone: 'success',
  },
];

const planDependencies = [
  { from: 'measure', to: 'quotes' },
  { from: 'quotes', to: 'approve' },
  { from: 'approve', to: 'strip' },
  { from: 'strip', to: 'pipes' },
  { from: 'strip', to: 'wiring' },
  { from: 'pipes', to: 'fit' },
  { from: 'wiring', to: 'fit' },
  { from: 'fit', to: 'paint' },
  { from: 'paint', to: 'keys' },
];

const timelineScales = ['day', 'week', 'month', 'quarter'] as const;
const timelineViews = ['chart', 'table'] as const;

const scaleOptions = timelineScales.map((value) => ({
  id: value,
  label: requireDefined(value[0]).toUpperCase() + value.slice(1),
}));

const viewOptions = [
  { id: 'chart', label: 'Chart' },
  { id: 'table', label: 'Table' },
];

const toolbar: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 12 };
const cellBox: CSSProperties = { width: 520 };

const days = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function applyChange(items: readonly TimelineItem[], next: TimelineItem) {
  return items.map((item) => (item.id === next.id ? next : item));
}

/** A timeline that applies its own changes, as an owner does. */
function OwnedTimeline({
  initialItems,
  onItemChange,
  ...props
}: Omit<TimelineProps, 'items'> & { initialItems: readonly TimelineItem[] }) {
  const [items, setItems] = useState(initialItems);
  return (
    <Timeline
      {...props}
      items={items}
      onItemChange={(next, previous) => {
        setItems((current) => applyChange(current, next));
        onItemChange?.(next, previous);
      }}
    />
  );
}

function ZoomCell({ scale, mode }: { scale: TimelineScale; mode: string }) {
  const props = {
    'aria-label': `Dinner plan by ${scale}`,
    rows: smallRows,
    dependencies: smallDependencies,
    scale,
    range: ranges[scale],
    getNow,
    timeZone: 'UTC',
  };
  return (
    <div style={cellBox}>
      {mode === 'editable' ? (
        <OwnedTimeline {...props} initialItems={smallItems} />
      ) : (
        <Timeline {...props} items={smallItems} />
      )}
    </div>
  );
}

/** The dinner plan in a right-to-left locale: time runs from the right, keys and drags follow. */
function RightToLeftCell() {
  return (
    <div dir="rtl" style={cellBox} data-lab-demo="rtl">
      <UiProvider locale="he-IL">
        <OwnedTimeline
          aria-label="Dinner plan, right to left"
          rows={smallRows}
          dependencies={smallDependencies}
          scale="day"
          range={ranges.day}
          getNow={getNow}
          timeZone="UTC"
          initialItems={smallItems}
        />
      </UiProvider>
    </div>
  );
}

function EdgeCell({ direction }: { direction: 'ltr' | 'rtl' }) {
  return (
    <div dir={direction} style={cellBox} data-lab-demo={`edges-${direction}`}>
      <UiProvider locale={direction === 'rtl' ? 'he-IL' : 'en-US'}>
        <OwnedTimeline
          aria-label={`March edges, ${direction}`}
          rows={smallRows}
          scale="day"
          range={ranges.day}
          getNow={getNow}
          timeZone="UTC"
          initialItems={edgeItems}
        />
      </UiProvider>
    </div>
  );
}

/** Items at the last supported days and one past them, which is left out (UIC-TIMELINE-1.2). */
const endItems: TimelineItem[] = [
  { id: 'wrap', rowId: 'close', label: 'Wrap-up', start: '9998-12-28', end: '9998-12-30' },
  { id: 'last', rowId: 'close', label: 'Last day', start: '9998-12-31', kind: 'milestone' },
  { id: 'past', rowId: 'close', label: 'Past the range', start: '9999-12-31' },
];

/** An editable timeline at the end of the supported range: moves and resizes stop at its last day. */
function RangeEndCell() {
  const [changes, setChanges] = useState(0);
  return (
    <div style={cellBox} data-lab-demo="range-end">
      <OwnedTimeline
        aria-label="Plan at the end of the range"
        rows={[{ id: 'close', label: 'Closing' }]}
        scale="day"
        range={{ start: '9998-12-26', end: '9998-12-31' }}
        initialItems={endItems}
        onItemChange={() => setChanges((count) => count + 1)}
      />
      <p>
        Changes: <output>{changes}</output>
      </p>
    </div>
  );
}

function LongRangeCell() {
  const [isShown, setShown] = useState(false);
  return (
    <div data-lab-demo="long-range" style={cellBox}>
      <Button onPress={() => setShown(!isShown)} aria-expanded={isShown}>
        {isShown ? 'Hide five-year plan' : 'Show five-year plan'}
      </Button>
      {isShown ? (
        <Timeline
          aria-label="Five-year plan"
          rows={smallRows}
          items={smallItems}
          selectionMode="single"
          scale="day"
          range={{ start: '2026-01-01', end: '2030-12-31' }}
          getNow={getNow}
          timeZone="UTC"
        />
      ) : null}
    </div>
  );
}

function StateCell({ state }: { state: string }) {
  const props = {
    'aria-label': `Dinner plan, ${state}`,
    rows: [{ id: 'all', label: 'Dinner', children: smallRows }],
    items: state === 'no items' ? [] : smallItems,
    dependencies: smallDependencies,
    range: ranges.week,
    getNow,
    timeZone: 'UTC',
  };
  return (
    <div style={cellBox}>
      <Timeline
        {...props}
        selectionMode="single"
        defaultSelectedKeys={state === 'selected' ? ['2'] : []}
        defaultExpandedKeys={state === 'collapsed' ? [] : undefined}
      />
    </div>
  );
}

/** The full plan: zoom and view switches, editing, selection and a record of the last change. */
function PlanDemo() {
  const [items, setItems] = useState(planItems);
  const [scale, setScale] = useState<TimelineScale>('week');
  const [view, setView] = useState<TimelineView>('chart');
  const [selected, setSelected] = useState<Set<Key>>(new Set());
  const [lastChange, setLastChange] = useState('None yet');
  const [isLocked, setLocked] = useState(false);
  const [isSingle, setSingle] = useState(false);
  const [keepsLengths, setKeepsLengths] = useState(false);
  const [isMonday, setMonday] = useState(false);
  const [isMarchOnly, setMarchOnly] = useState(false);
  const onItemChange = (next: TimelineItem) => {
    setItems((current) => applyChange(current, next));
    const end = next.end ?? next.start;
    const span = `${days.format(Date.parse(next.start))} to ${days.format(Date.parse(end))}`;
    setLastChange(`${next.label}: ${span}`);
  };
  return (
    <div data-lab-demo="plan">
      <div style={toolbar}>
        <SegmentedChoice
          aria-label="Zoom"
          options={scaleOptions}
          value={scale}
          onChange={(value) => setScale(readChoice(timelineScales, value, 'week'))}
          size="sm"
          sizing="content"
        />
        <SegmentedChoice
          aria-label="View"
          options={viewOptions}
          value={view}
          onChange={(value) => setView(readChoice(timelineViews, value, 'chart'))}
          size="sm"
          sizing="content"
        />
        <Button size="sm" onPress={() => setLocked((current) => !current)}>
          {isLocked ? 'Unlock timeline' : 'Lock timeline'}
        </Button>
        <Button
          size="sm"
          onPress={() =>
            setItems((current) =>
              current.map((item) =>
                item.id === 'strip'
                  ? { ...item, start: '2026-03-30', end: '2026-04-03', kind: 'bar' as const }
                  : item,
              ),
            )
          }
        >
          Postpone demolition
        </Button>
        <Button size="sm" onPress={() => setSingle((current) => !current)}>
          {isSingle ? 'Select several' : 'Select one at a time'}
        </Button>
        <Button size="sm" onPress={() => setKeepsLengths((current) => !current)}>
          {keepsLengths ? 'Allow resizing' : 'Keep lengths'}
        </Button>
        <Button size="sm" onPress={() => setMonday((current) => !current)}>
          {isMonday ? 'Weeks from the locale' : 'Weeks from Monday'}
        </Button>
        <Button size="sm" onPress={() => setMarchOnly((current) => !current)}>
          {isMarchOnly ? 'Show all dates' : 'Show March only'}
        </Button>
      </div>
      <Timeline
        aria-label="Kitchen renovation"
        rows={planRows}
        items={items}
        dependencies={planDependencies}
        scale={scale}
        range={isMarchOnly ? ranges.day : undefined}
        firstDayOfWeek={isMonday ? 'mon' : undefined}
        view={view}
        getNow={getNow}
        timeZone="UTC"
        selectionMode={isSingle ? 'single' : 'multiple'}
        selectedKeys={selected}
        onSelectionChange={(keys) =>
          setSelected(new Set(keys === 'all' ? items.map((item) => item.id) : keys))
        }
        onItemChange={isLocked ? undefined : onItemChange}
        canChangeItem={keepsLengths ? (_item, change) => change === 'move' : undefined}
      />
      <p data-lab-demo="last-change">Last change: {lastChange}</p>
      <p data-lab-demo="selection">Selected: {selected.size}</p>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Zoom levels"
      description="Days, weeks, months and quarters over the same plan, with progress, a milestone, dependencies and the today marker. Editable timelines move and resize their bars; fixed ones do not. The rows and items include numeric and text keys with the same spelling."
    >
      <StateMatrix
        axes={{ scale: ['day', 'week', 'month', 'quarter'], mode: ['editable', 'fixed'] }}
        render={({ mode, scale }) => <ZoomCell mode={mode} scale={scale} />}
      />
    </LabSection>
    <LabSection
      title="States"
      description="A selected bar, a collapsed group and a timeline with no items. The stew starts before the chopping ends, so their dependency is in conflict."
    >
      <StateMatrix
        axes={{ state: ['selected', 'collapsed', 'no items'] }}
        render={({ state }) => <StateCell state={state} />}
      />
    </LabSection>
    <LabSection
      title="Right to left"
      description="In a right-to-left locale time runs from the right edge, the row names pin to the right, dependencies mirror, and Left Arrow or a drag to the left moves an item later."
    >
      <RightToLeftCell />
    </LabSection>
    <LabSection
      title="Range edges"
      description="March only: Defrost and Pickling cross its ends and are cut there, Tasting falls on its last day, and Spring picnic in May is left out of the chart, so Tab never scrolls the bars away from the dates. Left to right and right to left."
    >
      <StateMatrix
        axes={{ direction: ['ltr', 'rtl'] as const }}
        render={({ direction }) => <EdgeCell direction={direction} />}
      />
    </LabSection>
    <LabSection
      title="End of the range"
      description="The last supported days, up to 31 December 9998. The last day is a full day wide, an item on a later day is left out, and moving or resizing Wrap-up stops at the last day without reporting a change once the item reaches it."
    >
      <RangeEndCell />
    </LabSection>
    <LabSection
      title="Long date range"
      description="Select a bar on a five-year day scale. The dates and gridlines stay in place while the selection changes."
    >
      <LongRangeCell />
    </LabSection>
    <LabSection
      title="Project plan"
      description="Nested groups that collapse, a locked milestone, drag and keyboard editing (arrows move by the zoom unit, Shift and arrows change the end; with Control, Alt or Meta the arrows do nothing), multiple selection, and the table view of the same items. The done part of a selected bar is deeper than the rest of it: select Collect quotes or Rewire. Dependencies name their predecessors even when those rows are hidden. Cancelling a drag discards its draft dates, and so does switching to the table or collapsing the bar's group while dragging. Select one at a time keeps only the first selected item shown as selected, and the next press starts from it. While dragging Strip kitchen, press Postpone demolition or Show March only from the keyboard to change the bar's dates or the chart's range. Releasing the pointer then reports no edit."
    >
      <PlanDemo />
    </LabSection>
    <LabSection
      title="Long plan"
      description="405 rows in five groups. Past 100 rows the chart draws its rows in chunks of 50: the chunks near the view draw, and the others stand in as their row names and task labels, as tall as their rows, so the scroll height, the connectors and find in page stay whole. Collapse Survey, focus Task 90, and press F2 to reopen Survey. Task 90 moves to another chunk and keeps keyboard focus."
    >
      <LongPlanDemo />
    </LabSection>
    <LabSection
      title="Expansion owned by the host"
      description="expandedKeys and onExpandedChange: the buttons open and close the groups from outside, the toggles in the row list report back to the same set, and the table view reads it too, so switching views keeps the groups as they were."
    >
      <ControlledExpansion />
    </LabSection>
    <LabSection
      title="Row height and selection modes"
      description="rowHeight 52 makes every row label, chart row, bar, row property and dependency connector follow the taller rows. Selection None (the default) gives items no pressed state and pressing them selects nothing, while arrows still move them; Single and Multiple select by press."
    >
      <RowHeightAndSelection />
    </LabSection>
    <LabSection
      title="Row properties"
      description="Duration, Dependencies and a host Status column beside the row names, turned on and off and shown in that order. A row with one item shows its own values; Raised beds holds two items, so it shows their count rather than a misleading total; the Site work group and the empty Pond row show nothing; Open day is a milestone. Long names give way to the values with an ellipsis, and moving an item updates its row."
    >
      <RowPropertiesDemo />
    </LabSection>
    <LabSection
      title="Task menus and editor"
      description="An item context menu reports the chosen action to the host. Mark complete and Remove demonstrate host-owned updates. Editing forms are host compositions of Dialog and fields; see the composition examples. Assignees and links remain part of the timeline presentation."
    >
      <TaskEditingDemo />
    </LabSection>
  </>,
);
