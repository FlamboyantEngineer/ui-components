import { useState } from 'react';
import {
  Timeline,
  type TimelineItem,
  type TimelineRow,
} from '../../src/components/timeline/index.js';

const stages = ['Survey', 'Design', 'Order parts', 'Build', 'Inspect'];

/** 400 rows of one task each in five stage groups, and a dependency from each task to the next. */
function makeLongPlan() {
  const rows: TimelineRow[] = stages.map((stage, group) => ({
    id: `stage ${group}`,
    label: stage,
    children: Array.from({ length: 80 }, (_, index) => ({
      id: `row ${group * 80 + index}`,
      label: `${stage} ${index + 1}`,
    })),
  }));
  const items: TimelineItem[] = Array.from({ length: 400 }, (_, index) => {
    const day = 2 + (index % 20);
    return {
      id: `task ${index}`,
      rowId: `row ${index}`,
      label: `Task ${index + 1}`,
      start: `2026-03-${String(day).padStart(2, '0')}`,
      end: `2026-03-${String(day + 3).padStart(2, '0')}`,
      progress: (index % 5) / 4,
    };
  });
  // Each task leads to the next, but for the last of every twenty, whose next starts again early.
  const dependencies = Array.from({ length: 399 }, (_, index) => index)
    .filter((index) => index % 20 !== 19)
    .map((index) => ({ from: `task ${index}`, to: `task ${index + 1}` }));
  return { rows, items, dependencies };
}

/** A plan of 405 rows: only the chunks near the view draw, the others stand in as text. */
export function LongPlanDemo() {
  const [{ rows, items: initial, dependencies }] = useState(makeLongPlan);
  const [items, setItems] = useState(initial);
  return (
    <div data-lab-demo="long-plan">
      <Timeline
        aria-label="Long plan"
        rows={rows}
        items={items}
        dependencies={dependencies}
        range={{ start: '2026-03-01', end: '2026-03-31' }}
        scale="day"
        getNow={() => new Date('2026-03-11T12:00:00Z')}
        timeZone="UTC"
        onItemChange={(next) =>
          setItems((current) => current.map((item) => (item.id === next.id ? next : item)))
        }
      />
    </div>
  );
}
