import { useState } from 'react';
import type { MenuEntry } from '../../src/components/menu/menu.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import {
  Timeline,
  type TimelineItem,
  type TimelinePerson,
  type TimelineRow,
  type TimelineView,
} from '../../src/components/timeline/index.js';
import type { Key } from '../../src/core/props.js';
import { readChoice } from './chrome/index.js';
import { requireDefined } from './require-defined.js';

const gardenRows: TimelineRow[] = [
  { id: 'beds', label: 'Beds' },
  { id: 'paths', label: 'Paths' },
  { id: 'opening', label: 'Opening' },
];

const people: TimelinePerson[] = [
  { id: 'ana', name: 'Ana Lima' },
  { id: 'leo', name: 'Leo Park' },
  { id: 'maria', name: 'Maria Santos' },
  { id: 'sam', name: 'Sam Ortiz' },
];

const ana = requireDefined(people[0]);
const leo = requireDefined(people[1]);
const maria = requireDefined(people[2]);

const gardenItems: TimelineItem[] = [
  {
    id: 'dig',
    rowId: 'beds',
    label: 'Dig beds',
    start: '2026-03-02',
    end: '2026-03-06',
    progress: 0.5,
    assignees: [ana],
    href: '#tasks/dig',
  },
  {
    id: 'sow',
    rowId: 'beds',
    label: 'Sow seeds',
    start: '2026-03-12',
    end: '2026-03-16',
    assignees: [ana, leo],
    href: '#tasks/sow',
  },
  {
    id: 'gravel',
    rowId: 'paths',
    label: 'Lay gravel',
    start: '2026-03-04',
    end: '2026-03-11',
    tone: 'info',
    isReadOnly: true,
  },
  {
    id: 'open',
    rowId: 'opening',
    label: 'Open day',
    start: '2026-03-21',
    kind: 'milestone',
    assignees: [maria],
  },
];

const viewOptions = [
  { value: 'chart', label: 'Chart' },
  { value: 'table', label: 'Table' },
];

/**
 * The commands of an item's menu: a link to its task card when it has one, then its edits; a
 * read-only item only shows its details.
 */
function itemMenu(item: TimelineItem): MenuEntry[] {
  const open: MenuEntry[] = item.href
    ? [{ id: 'open', label: 'Open task card', href: item.href }]
    : [];
  if (item.isReadOnly) return [...open, { id: 'edit', label: 'View details' }];
  const entries: MenuEntry[] = [...open, { id: 'edit', label: 'Edit' }];
  if (item.kind !== 'milestone') entries.push({ id: 'complete', label: 'Mark complete' });
  return [...entries, { id: 'remove', label: 'Remove' }];
}

function applyEdit(items: readonly TimelineItem[], edit: Partial<TimelineItem> & { id: Key }) {
  return items.map((item) => (item.id === edit.id ? { ...item, ...edit } : item));
}

/**
 * Items with context menus: the host receives Edit, Complete and Remove requests, and
 * the chart and the table show the same owned items.
 */
export function TaskEditingDemo() {
  const [items, setItems] = useState(gardenItems);
  const [view, setView] = useState<TimelineView>('chart');
  const [lastAction, setLastAction] = useState('None yet');
  const onAction = (key: Key, item: TimelineItem) => {
    setLastAction(`${String(key)} ${item.label}`);
    if (key === 'complete') {
      setItems((current) => applyEdit(current, { id: item.id, progress: 1 }));
    }
    if (key === 'remove') setItems((current) => current.filter((entry) => entry.id !== item.id));
  };
  return (
    <div data-lab-demo="task-menus">
      <div style={{ marginBottom: 12 }}>
        <SegmentedChoice
          aria-label="Task view"
          options={viewOptions}
          value={view}
          onChange={(value) => setView(readChoice(['chart', 'table'], value, 'chart'))}
          size="sm"
          sizing="content"
        />
      </div>
      <Timeline
        aria-label="Garden plan"
        rows={gardenRows}
        items={items}
        scale="day"
        range={{ start: '2026-03-01', end: '2026-03-24' }}
        getNow={() => new Date('2026-03-05T12:00:00Z')}
        timeZone="UTC"
        view={view}
        itemMenu={itemMenu}
        onItemMenuAction={onAction}
        onItemChange={(next) => setItems((current) => applyEdit(current, next))}
      />
      <p data-lab-log="task-menus">Last action: {lastAction}</p>
    </div>
  );
}
