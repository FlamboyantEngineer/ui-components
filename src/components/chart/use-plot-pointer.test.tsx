import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { LinkedLineChart } from './linked-line-chart.js';

const channel = {
  id: 'v',
  label: 'Voltage',
  unit: 'V',
  samples: [0, 1, 2, 3, 4].map((x) => ({ x, y: x })),
};

/** A chart whose page is scaled by two, and the screen x of a fraction of its x axis. */
function renderScaled(onVisibleRangeChange: (range: readonly [number, number]) => void) {
  render(
    <LinkedLineChart
      label="Capture"
      channels={[channel]}
      defaultVisibleRange={[1, 3]}
      onVisibleRangeChange={onVisibleRangeChange}
    />,
  );
  const viewport = screen.getByRole('group', { name: 'Voltage' });
  const width = requireDefined(viewport.querySelector('svg')?.viewBox.baseVal.width);
  vi.spyOn(viewport, 'offsetWidth', 'get').mockReturnValue(width);
  vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, width * 2, 400));
  const line = requireDefined(
    viewport.querySelector('[data-position="bottom"] .ui-chart-axis__line'),
  );
  const [left, right] = ['x1', 'x2'].map((name) => Number(line.getAttribute(name)));
  const at = (fraction: number) =>
    100 + 2 * (requireDefined(left) + fraction * (requireDefined(right) - requireDefined(left)));
  return { viewport, at };
}

it('UIC-CHART-14.1 selects and pans by the x under the pointer in a scaled page', async () => {
  const user = userEvent.setup();
  const change = vi.fn<(range: readonly [number, number]) => void>();
  const { viewport, at } = renderScaled(change);
  await user.keyboard('{Shift>}');
  await user.pointer([
    { keys: '[MouseLeft>]', target: viewport, coords: { clientX: at(0.25) } },
    { target: viewport, coords: { clientX: at(0.75) } },
    { keys: '[/MouseLeft]', target: viewport, coords: { clientX: at(0.75) } },
  ]);
  await user.keyboard('{/Shift}');
  const [low, high] = requireDefined(change.mock.lastCall)[0];
  expect(low).toBeCloseTo(1.5);
  expect(high).toBeCloseTo(2.5);
  await user.pointer([
    { keys: '[MouseLeft>]', target: viewport, coords: { clientX: at(0.75) } },
    { target: viewport, coords: { clientX: at(0.25) } },
    { keys: '[/MouseLeft]', target: viewport, coords: { clientX: at(0.25) } },
  ]);
  const [start, end] = requireDefined(change.mock.lastCall)[0];
  expect(start).toBeCloseTo(2);
  expect(end).toBeCloseTo(3);
});

it('UIC-CHART-14.1 zooms around the x under the pointer in a scaled page', () => {
  const change = vi.fn<(range: readonly [number, number]) => void>();
  const { viewport, at } = renderScaled(change);
  // user-event has no wheel events.
  fireEvent.wheel(viewport, { clientX: at(0.5), deltaY: -100, ctrlKey: true });
  const [start, end] = requireDefined(change.mock.lastCall)[0];
  expect(start).toBeCloseTo(1.2);
  expect(end).toBeCloseTo(2.8);
});

it('UIC-CHART-14.1 keeps a zoom made while the plot is dragged', async () => {
  const user = userEvent.setup();
  const change = vi.fn<(range: readonly [number, number]) => void>();
  const { viewport, at } = renderScaled(change);
  const readSpan = () => {
    const [low, high] = requireDefined(change.mock.lastCall)[0];
    return high - low;
  };
  await user.pointer([
    { keys: '[MouseLeft>]', target: viewport, coords: { clientX: at(0.5) } },
    { target: viewport, coords: { clientX: at(0.4) } },
  ]);
  expect(readSpan()).toBeCloseTo(2);
  // user-event has no wheel events.
  fireEvent.wheel(viewport, { clientX: at(0.4), deltaY: -100, ctrlKey: true });
  expect(readSpan()).toBeCloseTo(1.6);
  const [zoomed] = requireDefined(change.mock.lastCall)[0];
  await user.pointer([
    { target: viewport, coords: { clientX: at(0.3) } },
    { keys: '[/MouseLeft]', target: viewport, coords: { clientX: at(0.3) } },
  ]);
  expect(readSpan()).toBeCloseTo(1.6);
  expect(requireDefined(change.mock.lastCall)[0][0]).toBeCloseTo(zoomed + 0.16);
});
