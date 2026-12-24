import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import { Timeline, type TimelineItem, type TimelineRow } from './timeline.js';

const rows: TimelineRow[] = [
  { id: 'survey', label: 'Survey' },
  { id: 'build', label: 'Build' },
];
const items: TimelineItem[] = [
  { id: 'walls', rowId: 'build', label: 'Raise walls', start: '2026-03-16', end: '2026-03-20' },
  {
    id: 'measure',
    rowId: 'survey',
    label: 'Measure rooms',
    start: '2026-03-02',
    end: '2026-03-06',
    progress: 0.4,
  },
];

const tree = (selected: string[]) => (
  <Timeline
    aria-label="Plan"
    view="table"
    rows={rows}
    items={items}
    selectionMode="multiple"
    selectedKeys={selected}
  />
);

describe('Timeline table identity', () => {
  it('UIC-TIMELINE-3.2 keeps the columns and rows it hands the table, so a selection change redraws no row', async () => {
    const { rerender } = render(tree([]));
    await screen.findByRole('grid', { name: 'Plan' });
    const selected = await countCommits(() => {
      rerender(tree(['walls']));
    });
    expect(selected.drawn).not.toHaveProperty('TableDataRow');
    expect(selected.drawn).not.toHaveProperty('TableDataCell');
    expect(screen.getByRole('row', { name: /Raise walls/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
