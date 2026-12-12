import { fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { LinkedLineChart, type LinkedLineChartProps } from './linked-line-chart.js';
import { getYAxisKey } from './linked-model.js';

const grid = [0, 1, 2, 3, 4];
const voltage: LinkedChartChannel = {
  id: 'v',
  label: 'Voltage',
  unit: 'V',
  yAxis: 'volts',
  yRange: [0, 10],
  samples: grid.map((x) => ({ x, y: x * 2 })),
};
const probe: LinkedChartChannel = { ...voltage, id: 'p', label: 'Probe', yRange: [0, 8] };
const current: LinkedChartChannel = {
  id: 'i',
  label: 'Current',
  unit: 'A',
  yRange: [0, 1],
  samples: grid.map((x) => ({ x, y: x / 4 })),
};

const voltsKey = getYAxisKey(voltage, 'overlay');
const ampsKey = getYAxisKey(current, 'overlay');

function renderChart(props: Partial<LinkedLineChartProps> = {}) {
  render(
    <LinkedLineChart
      label="Capture"
      layout="overlay"
      allowsYZoom
      channels={[voltage, probe, current]}
      {...props}
    />,
  );
  const plots = [...document.querySelectorAll<SVGSVGElement>('svg.ui-chart__plot')];
  // jsdom lays nothing out: each plot sits at the page origin at its drawing size.
  for (const svg of plots) {
    const [, , width = 0, height = 0] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
  }
  return plots;
}

/** Sends a wheel at a point of a plot's drawing and reports whether the page may still scroll. */
function wheel(svg: SVGSVGElement, at: { x: number; y: number }, init: WheelEventInit = {}) {
  // user-event has no wheel events.
  return fireEvent.wheel(svg, {
    clientX: at.x,
    clientY: at.y,
    deltaY: -100,
    ctrlKey: true,
    ...init,
  });
}

const axisTicks = (index: number) =>
  [...document.querySelectorAll('.ui-linked-line-chart__y-axis')][index]?.textContent;

/** A point just inside an overlay axis's gutter, which ends at the axis line under its title. */
function gutterOf(index: number, y: number) {
  const titles = document.querySelectorAll('.ui-linked-line-chart__axis-title');
  return { x: Number(titles[index]?.getAttribute('x')) - 2, y };
}

it('UIC-CHART-15.7 zooms only the shared axis under the pointer around its value', () => {
  const ranges = vi.fn<(value: ReadonlyMap<string, ScaleInterval>) => void>();
  const visible = vi.fn();
  const [plot] = renderChart({ onYRangesChange: ranges, onVisibleRangeChange: visible });
  if (!plot) throw new Error('no plot');
  const before = [axisTicks(0), axisTicks(1)];
  expect(wheel(plot, gutterOf(0, 24))).toBe(false);
  expect(visible).not.toHaveBeenCalled();
  expect(ranges).toHaveBeenCalledTimes(1);
  const next = requireDefined(ranges.mock.lastCall)[0];
  expect([...next.keys()]).toEqual([voltsKey]);
  const [low, high] = next.get(voltsKey) ?? [0, 0];
  expect(high).toBe(10);
  expect(high - low).toBeCloseTo(8);
  expect(axisTicks(1)).toBe(before[1]);
  expect(axisTicks(0)).not.toBe(before[0]);
});

it('UIC-CHART-15.7 gives each overlay axis its own gutter and keeps the others', () => {
  const ranges = vi.fn<(value: ReadonlyMap<string, ScaleInterval>) => void>();
  const [plot] = renderChart({
    defaultYRanges: new Map([[voltsKey, [2, 4]]]),
    onYRangesChange: ranges,
  });
  if (!plot) throw new Error('no plot');
  wheel(plot, gutterOf(1, 180));
  const next = requireDefined(ranges.mock.lastCall)[0];
  expect(next.get(voltsKey)).toEqual([2, 4]);
  expect(next.get(ampsKey)?.[1]).toBeLessThan(1);
  expect(next.get(ampsKey)?.[0]).toBeGreaterThan(0);
});

it('UIC-CHART-15.7 leaves plain scrolling, the plot and a chart without y zoom to x zoom', () => {
  const ranges = vi.fn();
  const visible = vi.fn();
  const [plot] = renderChart({ onYRangesChange: ranges, onVisibleRangeChange: visible });
  if (!plot) throw new Error('no plot');
  expect(wheel(plot, { x: 10, y: 100 }, { ctrlKey: false })).toBe(true);
  wheel(plot, { x: 300, y: 100 });
  expect(ranges).not.toHaveBeenCalled();
  expect(visible).toHaveBeenCalledTimes(1);
});

it('UIC-CHART-15.7 zooms x over the gutters unless the host allows y zoom', () => {
  const ranges = vi.fn();
  const visible = vi.fn();
  const [plot] = renderChart({
    allowsYZoom: false,
    onYRangesChange: ranges,
    onVisibleRangeChange: visible,
  });
  if (!plot) throw new Error('no plot');
  wheel(plot, { x: 10, y: 100 });
  expect(ranges).not.toHaveBeenCalled();
  expect(visible).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menuitem', { name: 'Reset vertical axes' })).not.toBeInTheDocument();
});

it('UIC-CHART-15.7 zooms each stacked channel from its own gutter by channel key', () => {
  const ranges = vi.fn<(value: ReadonlyMap<string, ScaleInterval>) => void>();
  const [, second] = renderChart({ layout: 'stacked', onYRangesChange: ranges });
  if (!second) throw new Error('no plot');
  wheel(second, { x: 4, y: 60 });
  const next = requireDefined(ranges.mock.lastCall)[0];
  expect([...next.keys()]).toEqual([getYAxisKey(probe, 'stacked')]);
});

it('UIC-CHART-15.7 draws controlled ranges and resets them from the plot menu', async () => {
  const user = userEvent.setup();
  const ranges = vi.fn();
  const { rerender } = render(
    <LinkedLineChart
      label="Capture"
      layout="overlay"
      allowsYZoom
      channels={[voltage, current]}
      yRanges={new Map()}
      onYRangesChange={ranges}
    />,
  );
  const viewport = screen.getByRole('group', { name: 'Capture' });
  await user.pointer({ keys: '[MouseRight]', target: viewport });
  const menu = await screen.findByRole('menu');
  expect(within(menu).getByRole('menuitem', { name: 'Reset vertical axes' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await user.keyboard('{Escape}');
  rerender(
    <LinkedLineChart
      label="Capture"
      layout="overlay"
      allowsYZoom
      channels={[voltage, current]}
      yRanges={new Map([[voltsKey, [4, 6]]])}
      onYRangesChange={ranges}
    />,
  );
  expect(axisTicks(0)).toBe('4.04.55.05.56.0V');
  await user.pointer({ keys: '[MouseRight]', target: viewport });
  await user.click(await screen.findByRole('menuitem', { name: 'Reset vertical axes' }));
  expect(ranges).toHaveBeenCalledWith(new Map());
});

const chart = (ranges: ReadonlyMap<string, readonly [number, number]>) => (
  <LinkedLineChart
    label="Capture"
    layout="overlay"
    allowsYZoom
    channels={[voltage, current]}
    yRanges={ranges}
  />
);

const plotLeft = () =>
  Number(
    [...document.querySelectorAll('.ui-linked-line-chart__axis-title')].at(-1)?.getAttribute('x'),
  );

it('UIC-CHART-15.7 holds the widest gutter while zoomed and narrows it after a reset', () => {
  const { rerender } = render(chart(new Map()));
  const home = plotLeft();
  rerender(chart(new Map([[ampsKey, [0.1234, 0.1236]]])));
  const widest = plotLeft();
  expect(widest).toBeGreaterThan(home);
  rerender(chart(new Map([[voltsKey, [2, 4]]])));
  expect(plotLeft()).toBe(widest);
  rerender(chart(new Map()));
  expect(plotLeft()).toBe(home);
});

it('UIC-CHART-14.1 UIC-CHART-15.7 adds a pinch’s small deltas up to steps and zooms with Meta too', () => {
  const ranges = vi.fn<(value: ReadonlyMap<string, ScaleInterval>) => void>();
  const [plot] = renderChart({ onYRangesChange: ranges });
  if (!plot) throw new Error('no plot');
  for (let index = 0; index < 9; index += 1) {
    expect(wheel(plot, gutterOf(0, 24), { deltaY: -5 })).toBe(false);
  }
  expect(ranges).not.toHaveBeenCalled();
  wheel(plot, gutterOf(0, 24), { deltaY: -5 });
  expect(ranges).toHaveBeenCalledTimes(1);
  const [low, high] = requireDefined(ranges.mock.lastCall)[0].get(voltsKey) ?? [0, 0];
  expect(high - low).toBeCloseTo(8);
  expect(wheel(plot, gutterOf(0, 24), { ctrlKey: false, metaKey: true, deltaY: 100 })).toBe(false);
  expect(ranges).toHaveBeenCalledTimes(2);
  expect(requireDefined(ranges.mock.lastCall)[0].has(voltsKey)).toBe(false);
});
