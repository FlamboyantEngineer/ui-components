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
  yRange: [0, 10],
  samples: grid.map((x) => ({ x, y: x * 2 })),
};
const current: LinkedChartChannel = {
  id: 'i',
  label: 'Current',
  unit: 'A',
  yRange: [-1, 1],
  samples: grid.map((x) => ({ x, y: x / 4 - 0.5 })),
};

type Ranges = ReadonlyMap<string, ScaleInterval>;

const voltsKey = getYAxisKey(voltage, 'overlay');
const ampsKey = getYAxisKey(current, 'overlay');

function renderChart(props: Partial<LinkedLineChartProps> = {}) {
  const onYRangesChange = vi.fn<(ranges: Ranges) => void>();
  render(
    <LinkedLineChart
      label="Capture"
      layout="overlay"
      allowsYPan
      channels={[voltage, current]}
      onYRangesChange={onYRangesChange}
      {...props}
    />,
  );
  // jsdom lays nothing out: each plot sits at the page origin at its drawing size.
  for (const svg of document.querySelectorAll<SVGSVGElement>('svg.ui-chart__plot')) {
    const [, , width = 0, height = 0] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
  }
  return { onYRangesChange, viewport: screen.getByRole('group', { name: 'Capture' }) };
}

const axisLines = () => [...document.querySelectorAll('.ui-linked-line-chart__y-axis')];

/** A point in the strip of the overlay's `index`th axis, which ends at its title's x. */
function gutterOf(index: number, y: number) {
  const titles = document.querySelectorAll('.ui-linked-line-chart__axis-title');
  return { x: Number(titles[index]?.getAttribute('x')) - 2, y };
}

/** The plot's drawing area, from its clip rectangle. */
function plotBox() {
  const clip = requireDefined(document.querySelector('clipPath rect'));
  const top = Number(clip.getAttribute('y'));
  const bottom = top + Number(clip.getAttribute('height'));
  const left = Number(clip.getAttribute('x'));
  return { top, bottom, left, middle: (top + bottom) / 2 };
}

type User = ReturnType<typeof userEvent.setup>;
type Point = { x: number; y: number };

/** Holds `modifiers` (such as `{Control>}`) and the left button down at a point of the drawing. */
async function press(user: User, viewport: HTMLElement, at: Point, modifiers = '') {
  if (modifiers) await user.keyboard(modifiers);
  await user.pointer({
    keys: '[MouseLeft>]',
    target: viewport,
    coords: { clientX: at.x, clientY: at.y },
  });
}

async function dragTo(user: User, viewport: HTMLElement, at: Point) {
  await user.pointer({ target: viewport, coords: { clientX: at.x, clientY: at.y } });
}

async function release(user: User, viewport: HTMLElement) {
  await user.pointer({ keys: '[/MouseLeft]', target: viewport });
}

it('UIC-CHART-15.8 slides only the axis under a Ctrl+drag, keeping its span', async () => {
  const user = userEvent.setup();
  const { onYRangesChange, viewport } = renderChart();
  const amps = axisLines()[1]?.textContent;
  const { top, bottom } = plotBox();
  const start = gutterOf(0, top + 20);
  await press(user, viewport, start, '{Control>}');
  expect(viewport).toHaveAttribute('data-gesture', 'move-axis');
  // Down by a fifth of the plot: the values climb by a fifth of the span, 2 V.
  await dragTo(user, viewport, { x: start.x, y: start.y + (bottom - top) / 5 });
  await release(user, viewport);
  const [low, high] = requireDefined(onYRangesChange.mock.lastCall)[0].get(voltsKey) ?? [0, 0];
  expect(low).toBeCloseTo(2);
  expect(high).toBeCloseTo(12);
  expect(axisLines()[1]?.textContent).toBe(amps);
  expect(requireDefined(onYRangesChange.mock.lastCall)[0].has(ampsKey)).toBe(false);
});

it('UIC-CHART-15.8 snaps zero to the middle with a guide, and Alt drags freely', async () => {
  const user = userEvent.setup();
  const { onYRangesChange, viewport } = renderChart();
  const { top, bottom, middle } = plotBox();
  const start = gutterOf(0, bottom - 4);
  await press(user, viewport, start, '{Meta>}');
  // Zero starts at the bottom: moving it to 5 pixels below the middle reaches the snap.
  await dragTo(user, viewport, { x: start.x, y: start.y - (bottom - middle) + 5 });
  const [low, high] = requireDefined(onYRangesChange.mock.lastCall)[0].get(voltsKey) ?? [0, 0];
  expect(low).toBeCloseTo(-5);
  expect(high).toBeCloseTo(5);
  const guide = requireDefined(document.querySelector('.ui-linked-line-chart__zero-guide'));
  expect(Number(guide.getAttribute('y1'))).toBeCloseTo(middle);

  await user.keyboard('{Alt>}');
  await dragTo(user, viewport, { x: start.x, y: start.y - (bottom - middle) + 4 });
  await dragTo(user, viewport, { x: start.x, y: start.y - (bottom - middle) + 5 });
  const [free] = requireDefined(onYRangesChange.mock.lastCall)[0].get(voltsKey) ?? [0];
  // Unsnapped, zero stays 5 pixels below the middle.
  expect(free).toBeCloseTo((-(bottom - (middle + 5)) / (bottom - top)) * 10);
  expect(document.querySelector('.ui-linked-line-chart__zero-guide')).not.toBeInTheDocument();
  await release(user, viewport);
  expect(viewport).not.toHaveAttribute('data-gesture', 'move-axis');
});

it('UIC-CHART-15.8 snaps zero level with another axis’s zero', async () => {
  const user = userEvent.setup();
  // The current axis spans -1 to 3, so its zero sits a quarter of the way up.
  const { onYRangesChange, viewport } = renderChart({ yRanges: new Map([[ampsKey, [-1, 3]]]) });
  const { top, bottom } = plotBox();
  const level = bottom - (bottom - top) / 4;
  const start = gutterOf(0, bottom);
  await press(user, viewport, start, '{Control>}');
  await dragTo(user, viewport, { x: start.x, y: level - 6 });
  expect(
    Number(document.querySelector('.ui-linked-line-chart__zero-guide')?.getAttribute('y1')),
  ).toBeCloseTo(level);
  await release(user, viewport);
  const [low, high] = requireDefined(onYRangesChange.mock.lastCall)[0].get(voltsKey) ?? [0, 0];
  expect(low).toBeCloseTo(-2.5);
  expect(high).toBeCloseTo(7.5);
});

it('UIC-CHART-15.8 leaves a Ctrl+drag on a gutter to the plot unless the host allows y pan', async () => {
  const user = userEvent.setup();
  const { onYRangesChange, viewport } = renderChart({ allowsYPan: false, allowsYZoom: true });
  const start = gutterOf(0, 40);
  await press(user, viewport, start, '{Control>}');
  expect(viewport).not.toHaveAttribute('data-gesture', 'move-axis');
  await dragTo(user, viewport, { x: start.x, y: 80 });
  await release(user, viewport);
  expect(onYRangesChange).not.toHaveBeenCalled();
});

it('UIC-CHART-15.9 opens an axis’s own menu on its gutter', async () => {
  const user = userEvent.setup();
  const { onYRangesChange, viewport } = renderChart({ yRanges: new Map([[voltsKey, [2, 12]]]) });
  const at = gutterOf(0, 60);
  fireEvent.contextMenu(viewport, { clientX: at.x, clientY: at.y });
  const menu = await screen.findByRole('menu');
  const names = within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent);
  expect(names).toEqual(['Center zero', 'Align zero with Current (A)', 'Set range…', 'Reset axis']);
  await user.click(within(menu).getByRole('menuitem', { name: 'Center zero' }));
  expect(requireDefined(onYRangesChange.mock.lastCall)[0].get(voltsKey)).toEqual([-5, 5]);
});

it('UIC-CHART-15.9 resets one axis from its menu and offers no zero action on a zoom-only chart', async () => {
  const user = userEvent.setup();
  const { onYRangesChange, viewport } = renderChart({
    allowsYPan: false,
    allowsYZoom: true,
    yRanges: new Map<string, ScaleInterval>([
      [voltsKey, [2, 4]],
      [ampsKey, [0, 1]],
    ]),
  });
  const at = gutterOf(1, 60);
  fireEvent.contextMenu(viewport, { clientX: at.x, clientY: at.y });
  const menu = await screen.findByRole('menu');
  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Set range…', 'Reset axis']);
  await user.click(within(menu).getByRole('menuitem', { name: 'Reset axis' }));
  expect([...requireDefined(onYRangesChange.mock.lastCall)[0].keys()]).toEqual([voltsKey]);
});

it('UIC-CHART-15.9 opens the x axis menu below the plot and the data menu inside it', async () => {
  const user = userEvent.setup();
  const { viewport } = renderChart();
  const { bottom, left, top } = plotBox();
  fireEvent.contextMenu(viewport, { clientX: left + 50, clientY: bottom + 10 });
  let menu = await screen.findByRole('menu');
  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Zoom between cursors', 'Reset view']);
  await user.keyboard('{Escape}');
  fireEvent.contextMenu(viewport, { clientX: left + 50, clientY: top + 20 });
  menu = await screen.findByRole('menu');
  expect(within(menu).getByRole('menuitem', { name: 'Insert cursor' })).toBeInTheDocument();
  expect(within(menu).queryByRole('menuitem', { name: 'Vertical axes' })).not.toBeInTheDocument();
  expect(
    within(menu).queryByRole('menuitem', { name: 'Reset vertical axes' }),
  ).not.toBeInTheDocument();
});

it('UIC-CHART-15.9 keeps every axis action in the keyboard’s plot menu', async () => {
  const user = userEvent.setup();
  const { onYRangesChange, viewport } = renderChart();
  viewport.focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  const menu = await screen.findByRole('menu');
  expect(within(menu).getByRole('menuitem', { name: 'Reset vertical axes' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await user.click(within(menu).getByRole('menuitem', { name: 'Vertical axes' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Current (A)' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Align zero with Voltage (V)' }));
  // The voltage zero sits at the bottom, so the current axis's zero moves there: -0 to 2.
  const [low, high] = requireDefined(onYRangesChange.mock.lastCall)[0].get(ampsKey) ?? [1, 1];
  expect(low).toBeCloseTo(0);
  expect(high).toBeCloseTo(2);
});

it('UIC-CHART-15.8 keeps the macOS menu away from the Control+press of an axis drag', async () => {
  const user = userEvent.setup();
  const { viewport } = renderChart();
  const at = gutterOf(0, 60);
  await press(user, viewport, at, '{Control>}');
  const opened = fireEvent.contextMenu(viewport, { clientX: at.x, clientY: at.y, ctrlKey: true });
  expect(opened).toBe(false);
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  await release(user, viewport);
});
