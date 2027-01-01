import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { sampleLinkedChannel } from './cursor-sampling.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { LinkedLineChart } from './linked-line-chart.js';

const enable: LinkedChartChannel = {
  id: 'enable',
  label: 'Enable',
  states: [{ label: 'OFF' }, { label: 'ON', tone: 'success' }, { label: 'Hi-Z', isFloating: true }],
  samples: [
    { x: 0, y: 0 },
    { x: 2, y: 1 },
    { x: 6, y: 2 },
  ],
};
const voltage: LinkedChartChannel = {
  id: 'voltage',
  label: 'Voltage',
  unit: 'V',
  samples: [
    { x: 0, y: 0 },
    { x: 10, y: 5 },
  ],
};
const bytes: LinkedChartChannel = {
  id: 'bytes',
  label: 'Data',
  states: [{ label: 'Start' }],
  bus: { bits: 8 },
  samples: [
    { x: 0, y: 0 },
    { x: 1, y: null, value: 0xa5 },
    { x: 9, y: null },
  ],
};
const cursors = [
  { id: 'A', value: 1 },
  { id: 'B', value: 8 },
];

/** A readings row's cell: 0 holds the position, then each channel in order. */
function cellOf(row: string, column: number) {
  const found = screen.getAllByRole('row').find((r) => r.textContent.includes(row));
  return within(requireDefined(found)).getAllByRole('cell')[column];
}

it('UIC-CHART-18.2 UIC-CHART-18.3 UIC-CHART-18.4 names a state channel’s levels, readings and cursor values', () => {
  render(<LinkedLineChart label="Power" channels={[voltage, enable]} cursors={cursors} />);
  const lane = screen.getByRole('region', { name: 'Enable' });
  expect(within(lane).getByText('OFF', { selector: '.ui-chart-axis__label' })).toBeVisible();
  expect(within(lane).getByText('Hi-Z', { selector: '.ui-chart-axis__label' })).toBeVisible();
  // The last state holds to the newest sample of every channel, at x 10.
  expect(cellOf('Cursor A', 2)).toHaveTextContent('OFF');
  expect(cellOf('Cursor B', 2)).toHaveTextContent('Hi-Z');
  expect(cellOf('B − A', 2)).toHaveTextContent(/^$/);
  expect(cellOf('Peak-to-peak', 2)).toHaveTextContent(/^$/);
  expect(cellOf('B − A', 1)).toHaveTextContent('3.5');
  expect(within(lane).getByRole('slider', { name: 'A' })).toHaveAttribute(
    'aria-valuetext',
    expect.stringContaining('OFF'),
  );
  const level = lane.querySelector('.ui-linked-line-chart__state[data-tone="success"]');
  expect(level).toHaveAttribute('data-state', '1');
  expect(lane.querySelector('.ui-linked-line-chart__state[data-floating]')).not.toBeNull();
});

it('UIC-CHART-18.1 reads the held state for a host, and a gap as no reading', () => {
  expect(sampleLinkedChannel(enable, 3)).toMatchObject({ state: 1 });
  expect(sampleLinkedChannel(enable, 2)).toMatchObject({ state: 1 });
  expect(sampleLinkedChannel(bytes, 5)).toMatchObject({ value: 0xa5 });
  expect(sampleLinkedChannel(bytes, 9.5)).toBeNull();
});

it('UIC-CHART-18.5 UIC-CHART-18.7 changes a bus’s radix from the menu, kept by channel id', async () => {
  const user = userEvent.setup();
  const onRadixChange = vi.fn();
  const bus = { ...bytes, bus: { bits: 8, onRadixChange } };
  const { rerender } = render(
    <LinkedLineChart label="Bus" channels={[voltage, bus]} cursors={cursors} />,
  );
  expect(cellOf('Cursor B', 2)).toHaveTextContent('0xA5');
  const plot = within(screen.getByRole('region', { name: 'Data' })).getByRole('group', {
    name: 'Data',
  });
  plot.focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(await screen.findByRole('menuitem', { name: 'Data' }));
  await user.click(await screen.findByRole('menuitemradio', { name: 'Binary' }));
  expect(onRadixChange).toHaveBeenCalledWith('bin');
  expect(cellOf('Cursor B', 2)).toHaveTextContent('0b1010_0101');
  // Removing another channel keeps the reader's choice.
  rerender(<LinkedLineChart label="Bus" channels={[bus]} cursors={cursors} />);
  expect(cellOf('Cursor B', 1)).toHaveTextContent('0b1010_0101');
});

it('UIC-CHART-18.6 draws a point at each clock edge on the level the channel holds', () => {
  const clock: LinkedChartChannel = {
    id: 'clk',
    label: 'Clock',
    states: [{ label: '0' }, { label: '1' }],
    samples: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ x, y: x % 2 })),
  };
  const data: LinkedChartChannel = {
    id: 'data',
    label: 'Data line',
    states: [{ label: '0' }, { label: '1' }, { label: 'Z', isFloating: true }],
    sampling: { clock: 'clk', edge: 'rising', delay: 0.25, shape: 'diamond', tone: 'warning' },
    samples: [
      { x: 0, y: 1 },
      { x: 4, y: 2 },
      { x: 6, y: 0 },
    ],
  };
  render(<LinkedLineChart label="Logic" channels={[clock, data]} />);
  const lane = screen.getByRole('region', { name: 'Data line' });
  const points = lane.querySelectorAll('.ui-linked-line-chart__sample-point');
  // Rising edges at 1, 3, 5 and 7; the one read at 5.25 finds the line floating.
  expect(points).toHaveLength(3);
  for (const point of points) {
    expect(point).toHaveAttribute('data-shape', 'diamond');
    expect(point).toHaveAttribute('data-tone', 'warning');
  }
});
