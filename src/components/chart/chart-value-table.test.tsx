import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BarChart } from './bar-chart.js';
import { CalendarHeatmap } from './calendar-heatmap.js';
import { Chart } from './chart.js';
import { DonutChart } from './donut-chart.js';
import { EventChart } from './event-chart.js';
import { LineChart } from './line-chart.js';
import { LinkedLineChart } from './linked-line-chart.js';
import { ScatterChart } from './scatter-chart.js';

const writeCrates = ({ value }: { value: number }) => `${value} crates`;
const writeBoxes = ({ value }: { value: number }) => `${value} boxes`;
const table = { 'aria-label': 'Harvest', view: 'table' } as const;

const columns = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent);
const cells = () => screen.getAllByRole('cell').map((cell) => cell.textContent);

interface TableCase {
  name: string;
  /** The chart with the writer whose calls are counted, `data` 1 or 2 apart. */
  draw: (options: {
    format: typeof writeCrates;
    data: 'first' | 'second';
    heading?: string;
  }) => ReactElement;
}

const amounts = { first: [4], second: [6] };
const lines = {
  first: [{ id: 'a', label: 'Apples', points: [{ x: 1, y: 4 }] }],
  second: [{ id: 'a', label: 'Apples', points: [{ x: 1, y: 6 }] }],
};
const bars = {
  first: [{ id: 'a', label: 'Apples', values: amounts.first }],
  second: [{ id: 'a', label: 'Apples', values: amounts.second }],
};
const observations = {
  first: [{ id: 'a', label: 'Apples', points: [{ id: 'p', x: 1, y: 4 }] }],
  second: [{ id: 'a', label: 'Apples', points: [{ id: 'p', x: 1, y: 6 }] }],
};
const segments = {
  first: [{ id: 'a', label: 'Apples', value: 4 }],
  second: [{ id: 'a', label: 'Apples', value: 6 }],
};
const days = {
  first: [{ date: '2026-03-02', value: 4 }],
  second: [{ date: '2026-03-02', value: 6 }],
};
const categories = ['Monday'];

const cases: TableCase[] = [
  {
    name: 'LineChart',
    draw: ({ format, data, heading }) => (
      <LineChart {...table} series={lines[data]} formatValue={format} categoryLabel={heading} />
    ),
  },
  {
    name: 'BarChart',
    draw: ({ format, data, heading }) => (
      <BarChart
        {...table}
        categories={categories}
        series={bars[data]}
        formatValue={format}
        categoryLabel={heading}
      />
    ),
  },
  {
    name: 'ScatterChart',
    draw: ({ format, data, heading }) => (
      <ScatterChart {...table} series={observations[data]} formatValue={format} xLabel={heading} />
    ),
  },
  {
    name: 'DonutChart',
    draw: ({ format, data, heading }) => (
      <DonutChart
        {...table}
        segments={segments[data]}
        formatValue={format}
        categoryLabel={heading}
      />
    ),
  },
  {
    name: 'CalendarHeatmap',
    draw: ({ format, data }) => (
      <CalendarHeatmap {...table} days={days[data]} formatValue={format} />
    ),
  },
];

describe('ChartValueTable', () => {
  // The first test here loads the full table's code; later ones in this file find it loaded.
  it('UIC-CHART-1.3 shows the first rows of a long table until the full table has loaded', async () => {
    const user = userEvent.setup();
    const long = {
      columns: ['Day', 'Crates'],
      rows: Array.from({ length: 150 }, (_, day) => [`Day ${day}`, String(day * 2)]),
    };
    render(<Chart label="Harvest" summary="150 days" table={long} />);
    const toggle = screen.getByRole('button', { name: 'Show as table' });
    toggle.focus();
    await user.keyboard('{Enter}');
    const first = screen.getByRole('table', { name: 'Harvest' });
    expect(first).toHaveClass('ui-prose-table', 'ui-chart__table');
    expect(columns()).toEqual(['Day', 'Crates']);
    expect(first.querySelectorAll('tbody tr')).toHaveLength(100);
    expect(first).toHaveTextContent('Day 0');

    // Transforming the table's module graph for the first time takes seconds on a loaded machine.
    const full = await screen.findByRole('grid', { name: 'Harvest' }, { timeout: 15_000 });
    expect(full).toHaveAttribute('aria-rowcount', '151');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
  }, 20_000);

  it.each(cases)(
    'UIC-CHART-1.3 builds the table of a $name once while its data and writing stay',
    ({ name, draw }) => {
      const format = vi.fn(writeCrates);
      const { rerender } = render(draw({ format, data: 'first' }));
      expect(cells()).toContain('4 crates');
      format.mockClear();
      rerender(draw({ format, data: 'first' }));
      expect(format).not.toHaveBeenCalled();
      rerender(draw({ format, data: 'second' }));
      expect(cells()).toContain('6 crates');
      rerender(draw({ format: writeBoxes, data: 'second' }));
      expect(cells()).toContain('6 boxes');
      if (name === 'CalendarHeatmap') return;
      rerender(draw({ format: writeBoxes, data: 'second', heading: 'Stand' }));
      expect(columns()).toContain('Stand');
    },
  );

  it('UIC-CHART-1.3 builds the table of an EventChart once while its events and writing stay', () => {
    const first = [{ id: 1, label: 'Picked', start: 3 }];
    const second = [{ id: 1, label: 'Packed', start: 3 }];
    const formatX = vi.fn((value: number) => `${value} h`);
    const { rerender } = render(<EventChart {...table} events={first} formatX={formatX} />);
    expect(cells()).toContain('3 h (3)');
    formatX.mockClear();
    rerender(<EventChart {...table} events={first} formatX={formatX} />);
    expect(formatX).not.toHaveBeenCalled();
    rerender(<EventChart {...table} events={second} formatX={formatX} />);
    expect(screen.getByRole('rowheader', { name: 'Packed' })).toBeVisible();
    rerender(<EventChart {...table} events={second} formatX={(value) => `${value} min`} />);
    expect(cells()).toContain('3 min (3)');
  });

  it('UIC-CHART-1.3 builds the table of a LinkedLineChart once while its channels stay', () => {
    let reads = 0;
    const sample = {
      x: 1,
      y: 4,
      get upper() {
        reads += 1;
        return 5;
      },
      lower: 3,
    };
    const channels = [{ id: 'v', label: 'Voltage', samples: [sample] }];
    const { rerender } = render(<LinkedLineChart {...table} channels={channels} />);
    expect(cells()).toContain('5');
    reads = 0;
    rerender(<LinkedLineChart {...table} channels={channels} />);
    expect(reads).toBe(0);
    rerender(<LinkedLineChart {...table} channels={channels} xLabel="Elapsed time" />);
    expect(columns()).toContain('Elapsed time');
    rerender(
      <LinkedLineChart
        {...table}
        channels={[{ id: 'v', label: 'Current', samples: [{ x: 1, y: 7 }] }]}
        xLabel="Elapsed time"
      />,
    );
    expect(cells()).toContain('7');
  });
});
