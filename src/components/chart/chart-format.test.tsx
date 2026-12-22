import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { BarChart } from './bar-chart.js';
import { CalendarHeatmap } from './calendar-heatmap.js';
import type { ChartDatum, ChartTooltipContext } from './chart-format.js';
import { DonutChart } from './donut-chart.js';
import { LineChart, type LineChartSeries, type LineChartX } from './line-chart.js';
import { ScatterChart } from './scatter-chart.js';
import { Sparkline } from './sparkline.js';

const tooltip = () => document.querySelector<HTMLElement>('[role="tooltip"]');

const readings: LineChartSeries[] = [
  {
    id: 'heat',
    label: 'Heat',
    points: [
      { x: 0, y: 21.5 },
      { x: 1, y: null },
      { x: 2, y: 2400 },
    ],
  },
  {
    id: 'damp',
    label: 'Damp',
    points: [
      { x: 0, y: 0.42 },
      { x: 2, y: 0.58 },
    ],
  },
];

const units = (datum: ChartDatum<LineChartX>) =>
  datum.seriesId === 'heat' ? `${datum.value.toFixed(1)} kJ` : `${Math.round(datum.value * 100)}%`;

describe('chart formatters and tooltips', () => {
  it('UIC-CHART-4.7 writes values per series and axis labels compactly', async () => {
    const user = userEvent.setup();
    const formatValue = vi.fn(units);
    render(
      <LineChart
        aria-label="Readings"
        series={readings}
        formatValue={formatValue}
        formatAxisValue={(value) => `${value / 1000}k`}
        showLegend={false}
      />,
    );
    expect(screen.getAllByRole('img').map((point) => point.getAttribute('aria-label'))).toEqual([
      'Heat, 0: 21.5 kJ',
      'Heat, 2: 2400.0 kJ',
      'Damp, 0: 42%',
      'Damp, 2: 58%',
    ]);
    const labels = [...document.querySelectorAll('.ui-chart-axis[data-position="left"] text')];
    expect(labels.at(-1)?.textContent).toMatch(/k$/);
    for (const [datum] of formatValue.mock.calls) {
      expect(Number.isFinite(datum.value)).toBe(true);
    }
    await user.click(screen.getByRole('button', { name: 'Show as table' }));
    expect(
      within(screen.getByRole('table'))
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual(['CategoryHeatDamp', '021.5 kJ42%', '1', '22400.0 kJ58%']);
  });

  it('UIC-CHART-4.7 renders custom tooltip content from the same datum by pointer and keyboard', async () => {
    const user = userEvent.setup();
    const renderTooltip = vi.fn(({ datum, value, at }: ChartTooltipContext) => (
      <span data-custom>
        {datum.seriesLabel} sold {value} in {at}
      </span>
    ));
    render(
      <BarChart
        aria-label="Crates"
        categories={['Jan', 'Feb']}
        series={[{ id: 'apples', label: 'Apples', values: [12, 18] }]}
        formatValue={(datum) => `${datum.value} crates`}
        renderTooltip={renderTooltip}
      />,
    );
    const bar = screen.getByRole('img', { name: 'Apples, Feb: 18 crates' });
    await user.hover(bar);
    expect(tooltip()).toHaveTextContent('Apples sold 18 crates in Feb');
    const byPointer = renderTooltip.mock.lastCall?.[0];
    await user.unhover(bar);
    await user.tab();
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(bar).toHaveFocus();
    expect(tooltip()).toHaveTextContent('Apples sold 18 crates in Feb');
    expect(tooltip()?.querySelector('.ui-chart__tooltip-value')).toBeNull();
    expect(renderTooltip.mock.lastCall?.[0]).toEqual(byPointer);
    expect(byPointer?.datum).toEqual({
      seriesId: 'apples',
      seriesLabel: 'Apples',
      series: 0,
      at: 'Feb',
      value: 18,
    });
  });

  it('UIC-CHART-4.7 falls back to the default tooltip when the content is empty', async () => {
    const user = userEvent.setup();
    render(
      <BarChart
        aria-label="Crates"
        categories={['Jan']}
        series={[{ id: 'apples', label: 'Apples', values: [12] }]}
        renderTooltip={() => null}
      />,
    );
    await user.hover(screen.getByRole('img', { name: 'Apples, Jan: 12' }));
    expect(tooltip()?.querySelector('.ui-chart__tooltip-value')).toHaveTextContent('12');
  });

  it('UIC-CHART-4.7 UIC-CHART-10.1 gives a scatter chart value, per-axis and tooltip writers and axis ranges', async () => {
    const user = userEvent.setup();
    const formatAxisValue = vi.fn((value: number, axis: 'x' | 'y') =>
      axis === 'x' ? `${value} m` : `${value} t`,
    );
    const renderTooltip = vi.fn(({ datum, value, at }: ChartTooltipContext<number>) => (
      <span data-custom>
        {datum.seriesLabel} at {at} weighs {value}
      </span>
    ));
    render(
      <ScatterChart
        aria-label="Loads"
        series={[{ id: 'crane', label: 'Crane', points: [{ id: 1, x: 4, y: 2.5 }] }]}
        xRange={[0, 10]}
        yRange={[undefined, 5]}
        formatValue={(datum) => `${datum.value} tonnes at ${datum.at}`}
        formatAxisValue={formatAxisValue}
        renderTooltip={renderTooltip}
      />,
    );
    const point = screen.getByRole('img');
    expect(point).toHaveAccessibleName('Crane: x 4 m, y 2.5 tonnes at 4');
    const xTicks = [...document.querySelectorAll('.ui-chart-axis[data-position="bottom"] text')];
    expect(xTicks[0]?.textContent).toBe('0 m');
    expect(xTicks.at(-1)?.textContent).toBe('10 m');
    const yTicks = [...document.querySelectorAll('.ui-chart-axis[data-position="left"] text')];
    expect(yTicks.at(-1)?.textContent).toBe('5 t');
    await user.hover(point);
    expect(tooltip()).toHaveTextContent('Crane at 4 m weighs 2.5 tonnes at 4');
    expect(renderTooltip).toHaveBeenLastCalledWith({
      datum: { seriesId: 'crane', seriesLabel: 'Crane', series: 0, at: 4, value: 2.5 },
      value: '2.5 tonnes at 4',
      at: '4 m',
    });
    await user.unhover(point);
    await user.click(screen.getByRole('button', { name: 'Show as table' }));
    expect(within(screen.getByRole('table')).getAllByRole('row')[1]).toHaveTextContent(
      '1Crane4 m2.5 tonnes at 4',
    );
  });

  it('UIC-CHART-4.7 UIC-CHART-7.1 gives a donut chart value and tooltip writers by segment', async () => {
    const user = userEvent.setup();
    const renderTooltip = vi.fn(({ datum, value }: ChartTooltipContext<string | number>) => (
      <span data-custom>
        {datum.seriesLabel}: {value}
      </span>
    ));
    render(
      <DonutChart
        aria-label="Fruit"
        segments={[
          { id: 'apples', label: 'Apples', value: 3 },
          { id: 'pears', label: 'Pears', value: 1 },
        ]}
        formatValue={(datum) => `${datum.value} crates of ${String(datum.at)}`}
        renderTooltip={renderTooltip}
      />,
    );
    const apples = requireDefined(screen.getAllByRole('img')[0]);
    expect(apples).toHaveAccessibleName(/Apples.*3 crates of apples/);
    await user.hover(apples);
    expect(tooltip()).toHaveTextContent('Apples: 3 crates of apples');
    expect(renderTooltip.mock.lastCall?.[0].datum).toEqual({
      seriesId: 'apples',
      seriesLabel: 'Apples',
      series: 0,
      at: 'apples',
      value: 3,
    });
    await user.unhover(apples);
    await user.click(screen.getByRole('button', { name: 'Show as table' }));
    expect(within(screen.getByRole('table')).getAllByRole('row')[2]).toHaveTextContent(
      'Pears1 crates of pears',
    );
  });

  it('UIC-CHART-4.7 UIC-CHART-11.1 gives a calendar heatmap value and tooltip writers by day', async () => {
    const user = userEvent.setup();
    render(
      <CalendarHeatmap
        aria-label="Visits"
        days={[
          { date: '2026-03-02', value: 4 },
          { date: '2026-03-03', value: null },
        ]}
        formatValue={(datum) => `${datum.value} visits`}
        renderTooltip={({ at, value }) => <span data-custom>{`${at} had ${value}`}</span>}
      />,
    );
    const day = screen.getByRole('img', { name: /4 visits$/ });
    await user.hover(day);
    expect(tooltip()).toHaveTextContent(/had 4 visits$/);
    await user.unhover(day);
    await user.hover(screen.getByRole('img', { name: /Mar 3, 2026/ }));
    expect(tooltip()?.querySelector('[data-custom]')).toBeNull();
  });
});

it('UIC-CHART-4.7 names small values and places with the digits that tell them apart', () => {
  render(
    <>
      <LineChart
        label="Drift"
        series={[
          {
            id: 'a',
            label: 'A',
            points: [
              { x: 0.0001, y: 0.0002 },
              { x: 0.0002, y: 0.0004 },
              { x: 0.0003, y: -0.0001 },
            ],
          },
        ]}
      />
      <Sparkline aria-label="Week" values={[0.0002, 0.0004]} />
    </>,
  );
  const chart = screen.getByRole('figure', { name: 'Drift' });
  expect(
    within(chart)
      .getAllByRole('img')
      .map((point) => point.getAttribute('aria-label')),
  ).toEqual(['A, 0.0001: 0.0002', 'A, 0.0002: 0.0004', 'A, 0.0003: -0.0001']);
  expect(chart).toHaveAccessibleDescription(/from -0.0001 to 0.0004/);
  expect(screen.getByRole('img', { name: 'Week' })).toHaveAccessibleDescription(
    'Low 0.0002, high 0.0004, last 0.0004',
  );
});

/** The names of a chart's points at two date-times. */
function pointNames(first: string, second: string) {
  const { unmount } = render(
    <LineChart
      label="Burst"
      timeZone="UTC"
      series={[
        {
          id: 'a',
          label: 'A',
          points: [
            { x: first, y: 1 },
            { x: second, y: 2 },
          ],
        },
      ]}
    />,
  );
  const shown = screen.getAllByRole('img').map((point) => point.getAttribute('aria-label'));
  unmount();
  return shown;
}

it('UIC-CHART-6.1 names date-times to the part that tells them apart', () => {
  expect(pointNames('2024-10-04T13:24:17Z', '2024-10-04T13:25:22Z')).toEqual([
    'A, Oct 4, 2024, 1:24 PM: 1',
    'A, Oct 4, 2024, 1:25 PM: 2',
  ]);
  expect(pointNames('2024-10-04T13:24:17Z', '2024-10-04T13:24:22Z')).toEqual([
    'A, Oct 4, 2024, 1:24:17 PM: 1',
    'A, Oct 4, 2024, 1:24:22 PM: 2',
  ]);
  expect(pointNames('2024-10-04T13:24:17.1Z', '2024-10-04T13:24:17.3Z')).toEqual([
    'A, Oct 4, 2024, 1:24:17.100 PM: 1',
    'A, Oct 4, 2024, 1:24:17.300 PM: 2',
  ]);
});
