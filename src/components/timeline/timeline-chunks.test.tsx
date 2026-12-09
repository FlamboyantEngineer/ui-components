import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IntersectionObserverStub } from '../../../test/observers.js';
import { countCommits } from '../../../test/render-counts.js';
import { UiProvider } from '../../core/provider.js';
import { Timeline, type TimelineItem, type TimelineRow } from './timeline.js';

const range = { start: '2026-03-01', end: '2026-06-30' };
const getNow = () => new Date('2026-03-11T12:00:00Z');

/** `count` rows after a group of ten, each with one item a week long. */
function makeChart(count: number) {
  const rows: TimelineRow[] = [
    {
      id: 'group',
      label: 'Group',
      children: Array.from({ length: 10 }, (_, index) => ({
        id: `child ${index}`,
        label: `Child ${index}`,
      })),
    },
    ...Array.from({ length: count }, (_, index) => ({ id: `r${index}`, label: `Row ${index}` })),
  ];
  const items: TimelineItem[] = Array.from({ length: count }, (_, index) => ({
    id: `i${index}`,
    rowId: `r${index}`,
    label: `Task ${index}`,
    start: '2026-04-06',
    end: '2026-04-10',
  }));
  return { rows, items };
}

function renderChart(count: number) {
  const { rows, items } = makeChart(count);
  return render(
    <UiProvider locale="en-US">
      <Timeline
        aria-label="Plan"
        rows={rows}
        items={items}
        range={range}
        getNow={getNow}
        timeZone="UTC"
      />
    </UiProvider>,
  );
}

describe('Timeline chunks', () => {
  it('UIC-TIMELINE-1.14 mounts the chunks near the view and keeps every name and label as text', async () => {
    // An observer that reports nothing: only the first chunk is near, as before the view is known.
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    try {
      let container: HTMLElement | undefined;
      const counts = await countCommits(() => {
        ({ container } = renderChart(500));
      });
      expect(counts.mounted.TimelineItemButton).toBeLessThanOrEqual(50);
      expect(screen.getAllByRole('group', { name: /^Row \d+$/ }).length).toBeLessThan(50);
      expect(screen.queryByRole('group', { name: 'Row 300' })).not.toBeInTheDocument();
      const windows = container?.querySelectorAll('.ui-timeline__window') ?? [];
      // 511 visible rows make 11 chunks: ten stand in, in the row list and in the body.
      expect(windows).toHaveLength(20);
      expect(container?.querySelector('.ui-timeline__list')).toHaveTextContent('Row 499');
      expect(container?.querySelector('.ui-timeline__body')).toHaveTextContent('Task 300');
      expect(windows[0]).toHaveStyle({ height: `${50 * 36}px` });
      expect(container?.querySelector('.ui-timeline__body')).toHaveStyle({
        height: `${511 * 36}px`,
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('UIC-TIMELINE-1.14 draws every row of a short chart, or where IntersectionObserver is missing', () => {
    const { container, unmount } = renderChart(80);
    expect(screen.getByRole('group', { name: 'Row 79' })).toBeInTheDocument();
    expect(container.querySelector('.ui-timeline__window')).toBeNull();
    unmount();
    // jsdom has no IntersectionObserver: every chunk draws once mounted.
    const view = renderChart(300);
    expect(screen.getByRole('group', { name: 'Row 299' })).toBeInTheDocument();
    expect(view.container.querySelector('.ui-timeline__window')).toBeNull();
  });

  it('UIC-TIMELINE-1.14 keeps the elements of a row when collapsing a group moves it to another chunk', async () => {
    const user = userEvent.setup();
    renderChart(200);
    // Row 40 is the 52nd visible row, in the second chunk, until the group's ten children fold.
    const item = screen.getByRole('button', { name: /Task 40\b/ });
    const row = screen.getByRole('group', { name: 'Row 40' });
    await user.click(screen.getByRole('button', { name: /Group/ }));
    expect(screen.queryByRole('group', { name: 'Child 0' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Row 40' })).toBe(row);
    expect(screen.getByRole('button', { name: /Task 40\b/ })).toBe(item);
  });
});
