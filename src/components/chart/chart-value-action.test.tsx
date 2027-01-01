import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BarChart } from './bar-chart.js';
import { DonutChart } from './donut-chart.js';
import { LineChart } from './line-chart.js';

const months = ['Jan', 'Feb'];
const crates = [
  { id: 'north', label: 'North', values: [4, 6] },
  { id: 'south', label: 'South', values: [3, 5] },
];

describe('Chart value actions', () => {
  it('UIC-CHART-4.8 reports the clicked bar and the bar chosen with Enter or Space', async () => {
    const user = userEvent.setup();
    const onValueAction = vi.fn();
    render(
      <BarChart
        aria-label="Crates"
        categories={months}
        series={crates}
        onValueAction={onValueAction}
      />,
    );
    const bars = screen.getAllByRole('button', { name: /^(North|South),/ });
    expect(bars).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: 'North, Feb: 6' }));
    expect(onValueAction).toHaveBeenLastCalledWith({
      seriesId: 'north',
      seriesLabel: 'North',
      series: 0,
      at: 'Feb',
      value: 6,
    });
    screen.getByRole('button', { name: 'South, Jan: 3' }).focus();
    await user.keyboard('{Enter}');
    expect(onValueAction).toHaveBeenLastCalledWith(
      expect.objectContaining({ at: 'Jan', value: 3 }),
    );
    await user.keyboard(' ');
    expect(onValueAction).toHaveBeenCalledTimes(3);
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onValueAction).toHaveBeenCalledTimes(3);
  });

  it('UIC-CHART-4.8 leaves the values images without onValueAction', async () => {
    const user = userEvent.setup();
    render(<BarChart aria-label="Crates" categories={months} series={crates} />);
    expect(screen.queryAllByRole('button', { name: /^North,/ })).toHaveLength(0);
    expect(screen.getByRole('img', { name: 'North, Feb: 6' })).toBeInTheDocument();
    await user.click(screen.getByRole('img', { name: 'North, Feb: 6' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('North');
  });

  it('UIC-CHART-4.8 reports a line point and a donut slice', async () => {
    const user = userEvent.setup();
    const onLine = vi.fn();
    const onSlice = vi.fn();
    render(
      <>
        <LineChart
          aria-label="Open items"
          series={[
            {
              id: 'open',
              label: 'Open',
              points: [
                { x: 1, y: 8 },
                { x: 2, y: 5 },
              ],
            },
          ]}
          onValueAction={onLine}
        />
        <DonutChart
          label="Fruit"
          segments={[
            { id: 'apples', label: 'Apples', value: 60 },
            { id: 'pears', label: 'Pears', value: 30 },
          ]}
          onValueAction={onSlice}
        />
      </>,
    );
    await user.click(screen.getByRole('button', { name: /^Open, 2/ }));
    expect(onLine).toHaveBeenLastCalledWith(
      expect.objectContaining({ seriesId: 'open', at: 2, value: 5 }),
    );
    screen.getByRole('button', { name: /^Pears:/ }).focus();
    await user.keyboard('{Enter}');
    expect(onSlice).toHaveBeenLastCalledWith(
      expect.objectContaining({ seriesId: 'pears', value: 30 }),
    );
  });
});
