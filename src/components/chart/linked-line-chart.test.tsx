import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { LinkedLineChart } from './linked-line-chart.js';
import type {
  LinkedChartMeasurementContext,
  LinkedChartMeasurements,
} from './linked-measurements.js';
import type { LinkedChartCursor } from './use-chart-cursors.js';

const voltage = {
  id: 'v',
  label: 'Voltage',
  unit: 'V',
  samples: [
    { x: 0, y: 2 },
    { x: 2, y: 5, lower: 0, upper: 4 },
    { x: 4, y: 1 },
  ],
  threshold: 3,
};
const current = {
  id: 'i',
  label: 'Current',
  unit: 'A',
  samples: [
    { x: 0.1, y: 300 },
    { x: 3.6, y: 500 },
  ],
};
it('UIC-CHART-15.2 reports source samples and delta in source units within each channel’s support', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const measurements = vi.fn((_context: LinkedChartMeasurementContext) => []);
  const pair = [
    { id: 'A', value: 0 },
    { id: 'B', value: 3 },
  ];
  const view = (cursors: readonly LinkedChartCursor[]) => (
    <LinkedLineChart
      label="Signals"
      channels={[voltage, current]}
      cursors={cursors}
      onCursorsChange={change}
      measurements={measurements}
      xReferences={[{ id: 1, label: 'Start', value: 0 }]}
    />
  );
  const { rerender } = render(view(pair));
  const lane = screen.getByRole('region', { name: 'Voltage' });
  const cursor = within(lane).getByRole('slider', { name: 'B' });
  cursor.focus();
  await user.keyboard('{End}');
  const moved = [
    { id: 'A', value: 0 },
    { id: 'B', value: 4 },
  ];
  expect(change).toHaveBeenCalledExactlyOnceWith(moved);
  rerender(view(moved));
  expect(requireDefined(measurements.mock.lastCall)[0].pair).toEqual({
    deltaX: 4,
    channels: [
      {
        channelId: 'v',
        samples: [voltage.samples[0], voltage.samples[2]],
        deltaY: -1,
        peakToPeak: 4,
      },
      {
        channelId: 'i',
        samples: [null, null],
        deltaY: null,
        peakToPeak: 200,
      },
    ],
  });
  expect(cursor).toHaveAttribute('data-coordinate', '4');
  expect(screen.getByRole('figure')).toHaveAccessibleDescription(/Start/);
  expectHooksMatchSpec(document.body, 'CHART', {
    slots: ['ui-linked-line-chart__line', 'ui-linked-line-chart__cursor'],
  });
});

it('UIC-CHART-15.3 places peak-to-peak cursors and an out-of-band marker through the channel menu', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<LinkedLineChart label="Trace" channels={[voltage]} onMarkersChange={change} />);
  const lane = within(screen.getByRole('region', { name: 'Voltage' })).getByRole('group', {
    name: 'Voltage',
  });
  lane.focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(
    await screen.findByRole('menuitem', { name: 'Place cursors at minimum and maximum' }),
  );
  expect(screen.getByRole('slider', { name: 'A' })).toHaveAttribute('data-coordinate', '4');
  expect(screen.getByRole('slider', { name: 'B' })).toHaveAttribute('data-coordinate', '2');
  lane.focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(await screen.findByRole('menuitem', { name: 'Add marker' }));
  await user.click(await screen.findByRole('menuitem', { name: 'First sample outside band' }));
  expect(change).toHaveBeenCalledWith([expect.objectContaining({ value: 2 })]);
  expect(screen.getByRole('slider', { name: 'Marker 1' })).toHaveAttribute('data-coordinate', '2');
  expect(screen.getByRole('rowheader', { name: 'Marker 1' })).toBeVisible();
  screen.getByText('Marker 1', { selector: '[data-mark-id]' }).focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(await screen.findByRole('menuitem', { name: 'Remove Marker 1' }));
  expect(change).toHaveBeenLastCalledWith([]);
});

it('UIC-CHART-15.1 retains an empty capture until asynchronous samples arrive', () => {
  const { rerender } = render(
    <LinkedLineChart label="Capture" channels={[{ ...voltage, samples: [] }]} />,
  );
  expect(screen.getByRole('figure')).toHaveAttribute('data-empty', 'true');
  rerender(<LinkedLineChart label="Capture" channels={[voltage]} />);
  expect(screen.getByRole('figure')).not.toHaveAttribute('data-empty');
  expect(screen.getByRole('slider', { name: 'B' })).toHaveAttribute('data-coordinate', '4');
});

it('UIC-CHART-15.1 draws a valid acceptance band before any measurements arrive', () => {
  const bandChannel = {
    id: 'limits',
    label: 'Acceptance limits',
    samples: [],
    yScale: 'log' as const,
    band: [
      { x: 1, lower: 1, upper: 10 },
      { x: 3, lower: 4, upper: 20 },
    ],
  };
  const { rerender } = render(<LinkedLineChart label="Capture" channels={[bandChannel]} />);
  const figure = screen.getByRole('figure');
  expect(figure).not.toHaveAttribute('data-empty');
  const plot = screen.getByRole('region', { name: 'Acceptance limits' });
  expect(plot.querySelector('.ui-linked-line-chart__envelope')).toHaveAttribute(
    'd',
    expect.stringMatching(/Z$/),
  );
  expect(screen.getByRole('slider', { name: 'B' })).toHaveAttribute('data-coordinate', '3');
  rerender(
    <LinkedLineChart
      label="Capture"
      channels={[
        {
          ...bandChannel,
          band: [
            { x: 1, lower: 0, upper: 10 },
            { x: 3, lower: 20, upper: 4 },
          ],
        },
      ]}
    />,
  );
  expect(figure).toHaveAttribute('data-empty', 'true');
});

it('UIC-CHART-15.3 places a marker at an exact sub-microsecond coordinate from its field', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <LinkedLineChart
      label="Capture"
      channels={[
        {
          ...voltage,
          samples: [
            { x: 0, y: 1 },
            { x: 1e-6, y: 2 },
          ],
        },
      ]}
      xUnits={{ ns: 1e-9 }}
      formatX={(x) => String(x * 1e9) + ' ns'}
      defaultMarkers={[{ id: 'm', label: 'Probe', value: 2e-7 }]}
      onMarkersChange={change}
    />,
  );
  await user.click(screen.getByRole('button', { name: /^Edit Probe / }));
  const field = screen.getByLabelText('Probe', { selector: 'input' });
  await user.clear(field);
  expect(field).toHaveAttribute('type', 'text');
  await user.type(field, '820 ns');
  await user.tab();
  expect(change).toHaveBeenLastCalledWith([{ id: 'm', label: 'Probe', value: 820 * 1e-9 }]);
});

it('UIC-CHART-15.2 keeps the latest controlled B when a host updates it during a drag of A', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const view = (b: number) => (
    <LinkedLineChart
      channels={[voltage]}
      label="Capture"
      cursors={[
        { id: 'A', value: 1 },
        { id: 'B', value: b },
      ]}
      onCursorsChange={change}
    />
  );
  const { rerender } = render(view(2));
  const handle = screen.getByRole('slider', { name: 'A' });
  const viewport = screen.getByRole('group', { name: 'Voltage' });
  await user.pointer({ keys: '[MouseLeft>]', target: handle, coords: { clientX: 100 } });
  expect(handle).toHaveAttribute('data-dragging', 'true');
  rerender(view(3));
  await user.pointer({ target: viewport, coords: { clientX: 150 } });
  await user.pointer({ keys: '[/MouseLeft]', target: viewport });
  expect(handle).not.toHaveAttribute('data-dragging');
  expect(change).toHaveBeenCalledWith([
    { id: 'A', value: expect.any(Number) },
    { id: 'B', value: 3 },
  ]);
});

it('UIC-CHART-15.2 lists coincident fixed points and references separately from movable cursors', () => {
  const channels = [
    { ...voltage, points: [{ id: 'peak', label: 'Voltage peak', x: 2, y: 5 }] },
    { ...current, points: [{ id: 'peak', label: 'Current peak', x: 2, y: 499 }] },
  ];
  const props = {
    label: 'Signals',
    channels,
    cursors: [
      { id: 'A', value: 3 },
      { id: 'B', value: 1 },
    ],
    xReferences: [{ id: 'peak', label: 'Trigger', value: 2 }],
  };
  const { rerender } = render(<LinkedLineChart {...props} />);
  const table = within(screen.getByRole('table', { name: 'Cursor readings' }));
  expect(table.getByRole('columnheader', { name: 'Voltage (V)' })).toBeVisible();
  expect(
    within(table.getByRole('row', { name: /^Voltage peak/ })).getByRole('cell', { name: '5' }),
  ).toBeVisible();
  expect(
    within(table.getByRole('row', { name: /^Current peak/ })).getByRole('cell', { name: '499' }),
  ).toBeVisible();
  expect(
    within(table.getByRole('row', { name: /^Trigger/ })).getByRole('cell', { name: '5' }),
  ).toBeVisible();
  expect(table.getByRole('row', { name: /^B − A/ })).toHaveTextContent('-2');
  rerender(<LinkedLineChart {...props} visibleRange={[3, 4]} />);
  expect(table.getByRole('row', { name: /^Trigger/ })).toHaveTextContent('No data');
  expect(table.getByRole('row', { name: /^Current peak/ })).toHaveTextContent('499');
  const currentLane = screen.getByRole('region', { name: 'Current' });
  expect(currentLane.querySelectorAll('.ui-linked-line-chart__point')).toHaveLength(0);
});

it('UIC-CHART-15.3 requests insertion after Z without mutating a controlled list', async () => {
  const user = userEvent.setup();
  const cursors = Array.from({ length: 26 }, (_, i) => ({
    id: String.fromCharCode(65 + i),
    value: 1,
  }));
  const change = vi.fn();
  render(
    <LinkedLineChart
      label="Signals"
      channels={[voltage]}
      cursors={cursors}
      onCursorsChange={change}
    />,
  );
  const plot = within(screen.getByRole('region', { name: 'Voltage' })).getByRole('group', {
    name: 'Voltage',
  });
  plot.focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(await screen.findByRole('menuitem', { name: 'Insert cursor' }));
  expect(change).toHaveBeenCalledWith([...cursors, { id: 'AA', value: 2 }]);
  expect(screen.queryByRole('slider', { name: 'AA' })).not.toBeInTheDocument();
});

it('UIC-CHART-15.2 validates cursor names and preserves a controlled cursor’s key and label across moves', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const view = (label: string) => (
    <LinkedLineChart
      label="Signals"
      channels={[voltage]}
      cursors={[
        { id: 'A', label, value: 1 },
        { id: 'B', value: 3 },
      ]}
      onCursorsChange={change}
    />
  );
  const { rerender } = render(view('Start'));
  await user.click(screen.getByRole('button', { name: 'Edit Cursor name Cursor Start' }));
  const input = screen.getByRole('textbox', { name: 'Cursor name' });
  await user.clear(input);
  await user.type(input, 'B{Enter}');
  expect(await screen.findByText(/unique among the cursors/)).toBeVisible();
  expect(change).not.toHaveBeenCalled();
  await user.clear(input);
  await user.type(input, '  Rise  {Enter}');
  expect(change).toHaveBeenLastCalledWith([
    { id: 'A', label: 'Rise', value: 1 },
    { id: 'B', value: 3 },
  ]);
  expect(screen.getByRole('slider', { name: 'Start' })).toBeVisible();
  rerender(view('Rise'));
  screen.getByRole('slider', { name: 'Rise' }).focus();
  await user.keyboard('{End}');
  expect(change).toHaveBeenLastCalledWith([
    { id: 'A', label: 'Rise', value: 4 },
    { id: 'B', value: 3 },
  ]);
});

it('UIC-CHART-15.2 supplies original data and live positions for host measurements and accepts static results', async () => {
  const user = userEvent.setup();
  const channels = [
    { ...voltage, id: 1 },
    { ...current, id: '1' },
  ];
  const calculated = vi.fn((context: LinkedChartMeasurementContext) => [
    {
      id: 'window',
      label: 'Selected interval',
      value: context.cursors.map((c) => c.value).join(' to '),
      valuesByChannel: new Map<string | number, string>([
        [1, 'first'],
        ['1', 'second'],
      ]),
    },
  ]);
  const chart = (measurements: LinkedChartMeasurements) => (
    <LinkedLineChart
      label="Signals"
      channels={channels}
      defaultCursors={[
        { id: 'A', value: 1 },
        { id: 'B', value: 3 },
      ]}
      defaultMarkers={[{ id: 'probe', label: 'Probe', value: 1 }]}
      xReferences={[{ id: 'trigger', label: 'Trigger', value: 2 }]}
      measurements={measurements}
    />
  );
  const { rerender } = render(chart(calculated));
  const table = within(screen.getByRole('table', { name: 'Cursor readings' }));
  const row = within(table.getByRole('row', { name: /^Selected interval/ }));
  expect(row.getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
    '1 to 3',
    'first',
    'second',
  ]);
  const context = calculated.mock.lastCall?.[0];
  expect(context?.channels[0]?.samples).toBe(voltage.samples);
  expect(context?.visibleRange).toEqual([0, 4]);
  expect(context?.markers[0]?.id).toBe('probe');
  expect(context?.xReferences[0]?.id).toBe('trigger');
  expect(context?.sampleAt(1, 2)).toBe(voltage.samples[1]);
  expect(context?.sampleAt(1, 1)).toEqual(context?.pair?.channels[0]?.samples[0]);
  expect(context?.sampleAt(1, 1)?.interpolated).toBe(true);
  expect(context?.sampleAt(1, -1)).toBeNull();
  expect(context?.nearestDisplayedSample(1, 2)).toBe(voltage.samples[1]);
  expect(context?.nearestDisplayedSample('missing', 2)).toBeNull();
  const cursor = within(screen.getByRole('region', { name: 'Voltage' })).getByRole('slider', {
    name: 'B',
  });
  cursor.focus();
  await user.keyboard('{End}');
  expect(row.getByRole('cell', { name: '1 to 4' })).toBeVisible();
  await user.keyboard('{Delete}');
  expect(calculated.mock.lastCall?.[0].pair).toBeNull();
  rerender(chart([{ id: 1, label: 'Acquisition count', value: 0 }]));
  expect(table.queryByRole('row', { name: /^Selected interval/ })).not.toBeInTheDocument();
  expect(
    within(table.getByRole('row', { name: /^Acquisition count/ })).getByRole('cell', { name: '0' }),
  ).toBeVisible();
});

it('UIC-CHART-15.2 writes coordinates and differences without rounding noise, in the locale', () => {
  render(
    <UiProvider locale="de-DE">
      <LinkedLineChart
        label="Signals"
        channels={[
          {
            id: 'v',
            label: 'Voltage',
            unit: 'V',
            samples: [
              { x: 0, y: 0.1 },
              { x: 0.1, y: 0.1 },
              { x: 0.4, y: 0.3 },
              { x: 1, y: 0.7 },
            ],
          },
        ]}
        cursors={[
          { id: 'A', value: 0.1 },
          { id: 'B', value: 0.4 },
        ]}
        onCursorsChange={vi.fn()}
      />
    </UiProvider>,
  );
  expect(screen.getByText('|Δx| = 0,3')).toBeVisible();
  const lane = screen.getByRole('region', { name: 'Voltage' });
  expect(within(lane).getAllByText('0,6')).not.toHaveLength(0);
  expect(within(lane).getByRole('slider', { name: 'B' })).toHaveAttribute(
    'aria-valuetext',
    expect.stringContaining('0,4'),
  );
  const readings = screen.getByRole('table', { name: /readings/i });
  expect(readings).toHaveTextContent('0,2');
  expect(readings).not.toHaveTextContent(/0000|\d\.\d/);
});

it('UIC-CHART-15.3 edits a position in source units where the axis shows others', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <LinkedLineChart
      label="Signals"
      channels={[
        {
          id: 'v',
          label: 'Voltage',
          samples: Array.from({ length: 501 }, (_, index) => ({ x: index * 10, y: index })),
        },
      ]}
      defaultCursors={[{ id: 'A', value: 1230 }]}
      onCursorsChange={change}
      formatX={(x) => (x / 1000).toFixed(2)}
    />,
  );
  await user.click(screen.getByRole('button', { name: /^Edit Cursor A/ }));
  const input = screen.getByRole('textbox', { name: /Cursor A/ });
  expect(input).toHaveValue('1,230');
  await user.clear(input);
  await user.type(input, '1240{Enter}');
  expect(change).toHaveBeenLastCalledWith([{ id: 'A', value: 1240 }]);
});

it('UIC-CHART-4.5 says in its empty slot that no channel has samples', () => {
  render(<LinkedLineChart label="Capture" channels={[]} />);
  expect(screen.getByRole('figure')).toHaveAttribute('data-empty', 'true');
  expect(screen.getByText('No data', { selector: 'p.ui-chart__empty' })).toBeInTheDocument();
});
