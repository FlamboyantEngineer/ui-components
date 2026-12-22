import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { LineChart, type LineChartSeries } from './line-chart.js';
import { sampleRun } from './line-sampling.js';

describe('sampleRun', () => {
  it('UIC-CHART-6.6 keeps each column’s first, lowest, highest and last point, in order', () => {
    const run = [
      { x: 0.1, y: 5 },
      { x: 0.4, y: 9 },
      { x: 0.5, y: 1 },
      { x: 0.6, y: 4 },
      { x: 0.9, y: 6 },
      { x: 1.2, y: 3 },
      { x: 1.2, y: 8 },
    ];
    const copy = run.map((point) => ({ ...point }));
    const kept = sampleRun(run);
    expect(kept).toEqual([run[0], run[1], run[2], run[4], run[5], run[6]]);
    expect(kept[0]).toBe(run[0]);
    expect(run).toEqual(copy);
    expect(sampleRun(run)).toEqual(kept);
    expect(sampleRun([])).toEqual([]);
  });

  it('UIC-CHART-6.6 keeps the first of equal extremes and a column of one point once', () => {
    const run = [
      { x: 0, y: 2 },
      { x: 0.5, y: 2 },
      { x: 1, y: 7 },
      { x: 2.1, y: 1 },
      { x: 2.2, y: 1 },
      { x: 2.3, y: 5 },
      { x: 2.4, y: 5 },
      { x: 2.5, y: 3 },
    ];
    expect(sampleRun(run)).toEqual([run[0], run[1], run[2], run[3], run[5], run[7]]);
  });
});

describe('LineChart downsample', () => {
  const dense: LineChartSeries[] = [
    {
      id: 'dense',
      label: 'Dense',
      points: Array.from({ length: 3000 }, (_, x) => ({
        x,
        y: x === 1500 ? null : x === 700 ? 999 : x % 10,
      })),
    },
  ];

  it(
    'UIC-CHART-6.6 draws a bounded set of real points, keeping extremes, ends and breaks',
    { timeout: 15_000 },
    async () => {
      const user = userEvent.setup();
      render(<LineChart aria-label="Dense" series={dense} downsample showLegend={false} />);
      const points = screen.getAllByRole('img');
      expect(points.length).toBeLessThan(3000);
      expect(points[0]).toHaveAccessibleName('Dense, 0: 0');
      expect(points.at(-1)).toHaveAccessibleName('Dense, 2,999: 9');
      expect(screen.getByRole('img', { name: 'Dense, 700: 999' })).toBeInTheDocument();
      expect(
        document.querySelector('.ui-line-chart__line')?.getAttribute('d')?.match(/M/g),
      ).toHaveLength(2);
      expect(screen.getByRole('figure')).toHaveAccessibleDescription(
        '1 series, 2,999 values, from 0 to 999',
      );
      await user.tab();
      await user.tab();
      await user.keyboard('{ArrowRight}');
      expect(points[1]).toHaveFocus();
      // The table lists every value and draws the rows in view (UIC-CHART-1.3).
      stubElementSize(600, 200);
      await user.click(screen.getByRole('button', { name: 'Show as table' }));
      const table = screen.getByRole('grid', { name: 'Dense' });
      expect(table).toHaveAttribute('aria-rowcount', '3001');
      expect(within(table).getAllByRole('row').length).toBeLessThan(60);
      expect(within(table).getByRole('rowheader', { name: '0' })).toBeInTheDocument();
    },
  );

  it('UIC-CHART-6.6 leaves every point drawn with downsample off', () => {
    render(<LineChart aria-label="Dense" series={dense} downsample={false} showLegend={false} />);
    expect(screen.getAllByRole('img')).toHaveLength(2999);
  });

  it('UIC-CHART-6.6 samples by itself only a run with more points than twice the plot width', () => {
    const sparse: LineChartSeries = {
      id: 'sparse',
      label: 'Sparse',
      points: Array.from({ length: 40 }, (_, x) => ({ x: x * 75, y: x % 3 })),
    };
    render(<LineChart aria-label="Dense" series={[...dense, sparse]} showLegend={false} />);
    const drawn = screen.getAllByRole('img');
    expect(
      drawn.filter((point) => point.getAttribute('aria-label')?.startsWith('Sparse')),
    ).toHaveLength(40);
    expect(drawn.length).toBeLessThan(2999);
    expect(screen.getByRole('img', { name: 'Dense, 700: 999' })).toBeInTheDocument();
  });

  it('UIC-CHART-6.6 keeps focus and the tooltip on a value while samples arrive', async () => {
    const user = userEvent.setup();
    const wave = (count: number): LineChartSeries[] => [
      {
        id: 'wave',
        label: 'Wave',
        points: Array.from({ length: count }, (_, x) => ({ x, y: Math.sin(x * 1.7) * 100 })),
      },
    ];
    const { rerender } = render(<LineChart aria-label="Live" series={wave(3000)} />);
    const start = screen.getAllByRole('img');
    start[Math.floor(start.length / 2)]?.focus();
    // Some of these lengths leave the focused value out of its column's extremes.
    for (let count = 3001; count < 3120; count += 17) {
      const name = document.activeElement?.getAttribute('aria-label');
      rerender(<LineChart aria-label="Live" series={wave(count)} />);
      expect(document.activeElement).toHaveAttribute('aria-label', name);
      expect(screen.getByRole('tooltip')).toBeVisible();
    }
    const before = Number(document.activeElement?.getAttribute('cx'));
    await user.keyboard('{ArrowRight}');
    expect(Number(document.activeElement?.getAttribute('cx'))).toBeGreaterThanOrEqual(before);
    expect(document.activeElement).toHaveAttribute('role', 'img');
  });
});
