import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits, expectNotDrawn, totalDrawn } from '../../../test/render-counts.js';
import { UiProvider } from '../../core/provider.js';
import { Timeline, type TimelineItem, type TimelineRow } from './timeline.js';

const range = { start: '2026-03-01', end: '2026-06-30' };
const getNow = () => new Date('2026-03-11T12:00:00Z');

/** `count` items over `count / 10` rows, ten to a row, a week long each. */
function makeChart(count: number) {
  const rows: TimelineRow[] = Array.from({ length: count / 10 }, (_, index) => ({
    id: `r${index}`,
    label: `Row ${index}`,
  }));
  const items: TimelineItem[] = Array.from({ length: count }, (_, index) => {
    const day = String((index % 10) * 2 + 1).padStart(2, '0');
    return {
      id: `i${index}`,
      rowId: `r${Math.floor(index / 10)}`,
      label: `Item ${index}`,
      start: `2026-04-${day}`,
      end: `2026-04-${String(Number(day) + 1).padStart(2, '0')}`,
    };
  });
  return { rows, items };
}

function Host({ count }: { count: number }) {
  const [{ rows, items: initial }] = useState(() => makeChart(count));
  const [items, setItems] = useState(initial);
  return (
    <UiProvider locale="en-US">
      <button
        type="button"
        onClick={() =>
          setItems((current) =>
            current.map((item, index) => (index === 3 ? { ...item, label: 'Renamed' } : item)),
          )
        }
      >
        Rename one
      </button>
      <Timeline
        aria-label="Plan"
        rows={rows}
        items={items}
        range={range}
        getNow={getNow}
        timeZone="UTC"
        onItemChange={(next) =>
          setItems((current) => current.map((item) => (item.id === next.id ? next : item)))
        }
      />
    </UiProvider>
  );
}

describe('Timeline render cost', () => {
  it.each([100, 1000])(
    'UIC-TIMELINE-2.1 renders again only the item the host replaced, of %i items',
    async (count) => {
      const user = userEvent.setup();
      render(<Host count={count} />);
      // The first click moves the page to pointer input, which some parts follow on their own.
      await user.click(screen.getByRole('button', { name: 'Rename one' }));
      const changed = await countCommits(() =>
        user.click(screen.getByRole('button', { name: 'Rename one' })),
      );
      // Before, every item and row label rendered again: 240 at 100 items, 2,310 at 1,000.
      expect(changed.drawn.TimelineItemButton).toBe(1);
      expectNotDrawn(changed, 'TimelineRowLabel');
      expect(totalDrawn(changed)).toBeLessThan(20);
      expect(screen.getByRole('button', { name: /^Renamed\b/ })).toBeInTheDocument();
    },
    // Mounting 1,000 items takes about 2 s here and over 5 s on a CI runner; the count is what is held.
    30_000,
  );

  it('UIC-TIMELINE-2.1 renders again only the row labels whose items or predecessors changed', async () => {
    const rows: TimelineRow[] = ['a', 'b', 'c'].map((id) => ({ id, label: `Row ${id}` }));
    const items: TimelineItem[] = rows.map(({ id }, index) => ({
      id: `item-${id}`,
      rowId: id,
      label: `Item ${id}`,
      start: `2026-04-0${index + 1}`,
      end: `2026-04-0${index + 2}`,
    }));
    const view = (next: readonly TimelineItem[]) => (
      <UiProvider locale="en-US">
        <Timeline
          aria-label="Plan"
          rows={rows}
          items={next}
          range={range}
          getNow={getNow}
          timeZone="UTC"
          dependencies={[{ from: 'item-a', to: 'item-c' }]}
          rowColumns={['dependencies']}
        />
      </UiProvider>
    );
    const { rerender } = render(view(items));
    expect(
      screen.getByText('Item a', {
        selector: '.ui-timeline__row-value *, .ui-timeline__row-value',
      }),
    ).toBeInTheDocument();
    const renamed = items.map((item) =>
      item.id === 'item-a' ? { ...item, label: 'First' } : item,
    );
    const counts = await countCommits(() => rerender(view(renamed)));
    // The renamed item, and the item whose predecessor it is, which names it.
    expect(counts.drawn.TimelineItemButton).toBe(2);
    // Row a holds the renamed item and row c names it; row b is left alone.
    expect(counts.drawn.TimelineRowLabel).toBe(2);
    expect(
      screen.getByText('First', { selector: '.ui-timeline__row-value *, .ui-timeline__row-value' }),
    ).toBeInTheDocument();
  });
});
