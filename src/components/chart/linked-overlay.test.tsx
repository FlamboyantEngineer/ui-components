import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { LinkedChartPlotTarget } from './linked-actions.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { LinkedLineChart } from './linked-line-chart.js';

const grid = [0, 1, 2, 3, 4];
const voltage: LinkedChartChannel = {
  id: 'v',
  label: 'Voltage',
  unit: 'V',
  yAxis: 'volts',
  samples: grid.map((x) => ({ x, y: [0, 2, 5, 3, 1][x] ?? 0 })),
  reference: grid.map((x) => ({ x, y: 2 })),
  band: [
    { x: 0, lower: -1, upper: 4 },
    { x: 4, lower: -1, upper: 4 },
  ],
  baseline: 0.5,
};
const probe: LinkedChartChannel = {
  id: 'p',
  label: 'Probe',
  unit: 'V',
  yAxis: 'volts',
  samples: grid.map((x) => ({ x, y: x })),
};
const current: LinkedChartChannel = {
  id: 'i',
  label: 'Current',
  unit: 'A',
  samples: grid.map((x) => ({ x, y: x / 10 })),
  baseline: 0,
};
const start = { name: 'start', label: 'Start', x: 1, isPermanent: true };

it('UIC-CHART-15.5 draws every channel in one plot with an axis per channel or shared group', () => {
  render(
    <LinkedLineChart
      label="Capture"
      layout="overlay"
      channels={[voltage, probe, current]}
      cursorList={[start]}
    />,
  );
  expect(screen.getByRole('figure')).toHaveAttribute('data-layout', 'overlay');
  const overlay = screen.getByRole('region', { name: 'Capture' });
  expect(screen.queryByRole('region', { name: 'Voltage' })).not.toBeInTheDocument();
  expect(overlay.querySelectorAll('svg.ui-chart__plot')).toHaveLength(1);
  const axes = [...overlay.querySelectorAll('.ui-linked-line-chart__y-axis')];
  expect(axes.map((axis) => axis.textContent?.match(/[VA]$/)?.[0])).toEqual(['V', 'A']);
  expect(axes[0]).not.toHaveAttribute('data-series');
  expect(axes[1]).toHaveAttribute('data-series', '2');
  expect(overlay.querySelectorAll('.ui-linked-line-chart__baseline')).toHaveLength(2);
  expect(screen.getAllByRole('slider', { name: 'Start' })).toHaveLength(1);
  expect(overlay.querySelectorAll('.ui-linked-line-chart__dot')).toHaveLength(3);
  expect(screen.getByRole('slider', { name: 'Start' })).toHaveAttribute(
    'aria-valuetext',
    '1, Voltage 2 V, Probe 1 V, Current 0.1 A',
  );
  expectHooksMatchSpec(document.body, 'CHART', {
    slots: [
      'ui-linked-line-chart__overlay',
      'ui-linked-line-chart__surface',
      'ui-linked-line-chart__series',
      'ui-linked-line-chart__y-axis',
      'ui-linked-line-chart__axis-title',
      'ui-linked-line-chart__legend-group',
      'ui-linked-line-chart__baseline',
      'ui-linked-line-chart__dot',
    ],
  });
});

const series = () => document.querySelector('.ui-linked-line-chart__series[data-key="v"]');

it('UIC-CHART-15.5 UIC-CHART-2.4 toggles each channel layer from a vertical legend', async () => {
  const user = userEvent.setup();
  render(<LinkedLineChart label="Capture" layout="overlay" channels={[voltage, current]} />);
  const legend = screen.getByRole('toolbar', { name: /^Voltage/ });
  expect(legend).toHaveAttribute('data-orientation', 'vertical');
  expect(
    within(legend)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Voltage (V)', 'Reference', 'Band', 'Baseline']);
  expect(series()?.querySelector('.ui-linked-line-chart__envelope')).not.toBeNull();
  await user.click(within(legend).getByRole('button', { name: 'Band' }));
  expect(series()?.querySelector('.ui-linked-line-chart__envelope')).toBeNull();
  expect(
    document.querySelector('[data-key="i"] .ui-linked-line-chart__baseline'),
  ).toBeInTheDocument();
  within(legend).getByRole('button', { name: 'Voltage (V)' }).focus();
  await user.keyboard('{ArrowDown}');
  expect(within(legend).getByRole('button', { name: 'Reference' })).toHaveFocus();
});

it('UIC-CHART-15.2 keeps a permanent cursor movable but not deletable', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <LinkedLineChart
      label="Capture"
      layout="overlay"
      channels={[voltage]}
      defaultCursorList={[start, { name: 'A', x: 3 }]}
      onCursorListChange={change}
    />,
  );
  const mark = screen.getByRole('slider', { name: 'Start' });
  mark.focus();
  await user.keyboard('{Delete}');
  expect(change).not.toHaveBeenCalled();
  await user.keyboard('{End}');
  expect(change).toHaveBeenLastCalledWith([
    { ...start, x: 4 },
    { name: 'A', x: 3 },
  ]);
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await screen.findByRole('menuitem', { name: 'Insert cursor' });
  expect(screen.queryByRole('menuitem', { name: 'Delete cursor' })).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('button', { name: /^Edit Start/ })).not.toBeInTheDocument();
});

it('UIC-CHART-15.6 exposes hooks for a host-built readings table', async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  const action = vi.fn<(target: LinkedChartPlotTarget) => void>();
  render(
    <LinkedLineChart
      label="Capture"
      layout="overlay"
      readings="hidden"
      channels={[voltage, current]}
      cursorList={[start]}
      highlights={[{ type: 'sample', channelId: 'v', x: 2, y: 5 }]}
      onMarkSelect={select}
      getPlotActions={(target) => [
        { id: 'here', label: 'Move origin here', onAction: () => action(target) },
      ]}
    />,
  );
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(document.querySelectorAll('.ui-linked-line-chart__sample-ring')).toHaveLength(1);
  await user.click(screen.getByRole('slider', { name: 'Start' }));
  expect(select).toHaveBeenLastCalledWith({ type: 'cursor', name: 'start' });
  screen.getByRole('group', { name: 'Capture' }).focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(await screen.findByRole('menuitem', { name: 'Move origin here' }));
  expect(action).toHaveBeenCalledWith({ x: 2, channelId: undefined });
});

it('UIC-CHART-15.6 names the channel in stacked plot actions', async () => {
  const user = userEvent.setup();
  const getPlotActions = vi.fn(() => []);
  render(<LinkedLineChart label="Capture" channels={[current]} getPlotActions={getPlotActions} />);
  screen.getByRole('group', { name: 'Current' }).focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await screen.findByRole('menuitem', { name: 'Insert cursor' });
  expect(getPlotActions).toHaveBeenCalledWith({ x: 2, channelId: 'i' });
});
