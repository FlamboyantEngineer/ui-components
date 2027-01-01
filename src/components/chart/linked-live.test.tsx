import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import type { LinkedChartChannel, LinkedChartSample } from './linked-channel.js';
import { LinkedLineChart } from './linked-line-chart.js';
import { appendLinkedSamples } from './linked-stream.js';

const upTo = (end: number): LinkedChartSample[] =>
  Array.from({ length: end + 1 }, (_, x) => ({ x, y: x % 3 }));

function channels(samples: readonly LinkedChartSample[]): LinkedChartChannel[] {
  return [{ id: 'signal', label: 'Signal', samples }];
}

function range() {
  const viewport = screen.getByRole('group', { name: 'Signal' });
  return [viewport.dataset.rangeStart, viewport.dataset.rangeEnd].map(Number);
}

function renderLive(onVisibleRangeChange?: (range: ScaleInterval) => void) {
  const view = render(
    <LinkedLineChart
      label="Stream"
      channels={channels(upTo(3))}
      liveSpan={10}
      onVisibleRangeChange={onVisibleRangeChange}
    />,
  );
  const stream = (end: number) =>
    view.rerender(
      <LinkedLineChart
        label="Stream"
        channels={channels(appendLinkedSamples(upTo(3), upTo(end), { keepSpan: 30 }))}
        liveSpan={10}
        onVisibleRangeChange={onVisibleRangeChange}
      />,
    );
  return { stream };
}

it('UIC-CHART-19.2 fills the window from the oldest sample, then follows the newest', () => {
  const { stream } = renderLive();
  expect(screen.getByRole('button', { name: 'Live' })).toHaveAttribute('aria-pressed', 'true');
  expect(range()).toEqual([0, 10]);
  stream(25);
  expect(range()).toEqual([15, 25]);
});

it('UIC-CHART-19.2 holds the view a reader moves and follows again on Live', async () => {
  const onVisibleRangeChange = vi.fn<(range: ScaleInterval) => void>();
  const { stream } = renderLive(onVisibleRangeChange);
  stream(25);
  const user = userEvent.setup();
  await user.click(screen.getByRole('group', { name: 'Signal' }));
  await user.keyboard('{ArrowLeft}');
  const live = screen.getByRole('button', { name: 'Live' });
  expect(live).toHaveAttribute('aria-pressed', 'false');
  expect(onVisibleRangeChange).toHaveBeenLastCalledWith([13, 23]);
  stream(40);
  expect(range()).toEqual([13, 23]);
  stream(45);
  // The samples under the held start are gone, so the view slides forward at its width.
  expect(range()).toEqual([15, 25]);
  await user.keyboard('+');
  await user.click(live);
  expect(live).toHaveAttribute('aria-pressed', 'true');
  // Following again keeps the reader's zoom.
  expect(range()).toEqual([40, 45]);
  await user.click(live);
  stream(50);
  expect(range()).toEqual([40, 45]);
  expect(live).toHaveAttribute('aria-pressed', 'false');
});

it('UIC-CHART-19.2 follows a liveSpan set or changed after it mounts, at the new width', () => {
  const samples = channels(upTo(100));
  const view = render(<LinkedLineChart label="Stream" channels={samples} />);
  expect(range()).toEqual([0, 100]);
  view.rerender(<LinkedLineChart label="Stream" channels={samples} liveSpan={10} />);
  expect(range()).toEqual([90, 100]);
  view.rerender(<LinkedLineChart label="Stream" channels={samples} liveSpan={50} />);
  expect(range()).toEqual([50, 100]);
});

it('UIC-CHART-19.2 keeps a width the reader chose when the liveSpan changes', async () => {
  const samples = channels(upTo(100));
  const view = render(<LinkedLineChart label="Stream" channels={samples} liveSpan={10} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('group', { name: 'Signal' }));
  await user.keyboard('+');
  await user.click(screen.getByRole('button', { name: 'Live' }));
  expect(range()).toEqual([95, 100]);
  view.rerender(<LinkedLineChart label="Stream" channels={samples} liveSpan={50} />);
  expect(range()).toEqual([95, 100]);
});
