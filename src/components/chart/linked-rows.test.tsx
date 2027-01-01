import { fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { LinkedLineChart, type LinkedLineChartProps } from './linked-line-chart.js';
import { getYAxisKey } from './linked-model.js';

const ramp: LinkedChartChannel = {
  id: 'ramp',
  label: 'Ramp',
  unit: 'V',
  samples: Array.from({ length: 11 }, (_, x) => ({ x, y: x * 10 })),
};
const level: LinkedChartChannel = {
  id: 'level',
  label: 'Level',
  yRange: [0, 50],
  samples: Array.from({ length: 11 }, (_, x) => ({ x, y: 20 })),
};
const bus: LinkedChartChannel = {
  id: 'bus',
  label: 'Data',
  states: [{ label: 'Start' }],
  bus: { bits: 8 },
  samples: [
    { x: 0, y: 0 },
    { x: 2, y: null, value: 0x5a },
    { x: 8, y: null },
  ],
};

function renderRows(props: Partial<LinkedLineChartProps> = {}) {
  const view = render(
    <LinkedLineChart label="Capture" layout="rows" channels={[ramp, level, bus]} {...props} />,
  );
  const svg = requireDefined(document.querySelector<SVGSVGElement>('svg.ui-chart__plot'));
  // jsdom lays nothing out: the plot sits at the page origin at its drawing size.
  const [, , width = 0, height = 0] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
  return { ...view, svg, height };
}

/** The miniature axis labels of the row at `index`, from the left axes in row order. */
function rowLabels(index: number) {
  const rows = [
    ...document.querySelectorAll('.ui-linked-line-chart__rows .ui-linked-line-chart__series'),
  ];
  const axis = rows[index]?.querySelector('.ui-chart-axis[data-position="left"]');
  return [...(axis?.querySelectorAll('.ui-chart-axis__label') ?? [])].map((l) => l.textContent);
}

/** The middle of a row's gutter, left of the plot. */
function gutterOf(index: number) {
  const names = document.querySelectorAll('.ui-linked-line-chart__row-name');
  return { x: 2, y: Number(names[index]?.getAttribute('y')) };
}

it('UIC-CHART-15.10 draws every channel as a named row of one plot over one x axis', () => {
  const { container, height } = renderRows();
  const rows = screen.getByRole('region', { name: 'Capture' });
  expect(container.querySelector('.ui-linked-line-chart')).toHaveAttribute('data-layout', 'rows');
  expect(
    [...rows.querySelectorAll('.ui-linked-line-chart__row-name')].map((n) => n.textContent),
  ).toEqual(['Ramp (V)', 'Level', 'Data']);
  expect(rows.querySelectorAll('.ui-linked-line-chart__row-separator')).toHaveLength(2);
  expect(rows.querySelectorAll('.ui-chart-axis[data-position="bottom"]')).toHaveLength(1);
  // A 16px strip for the cursor names, three 32px rows and the x axis.
  expect(height).toBe(16 + 3 * 32 + 28);
  // The bus row draws its value and no miniature axis.
  expect(within(rows).getByText('0x5A')).toBeVisible();
  expect(rowLabels(2)).toEqual([]);
});

it('UIC-CHART-15.10 fits an amplitude row to the view and keeps a fixed range', () => {
  const { rerender } = renderRows();
  expect(rowLabels(0)).toEqual(['0', '100']);
  expect(rowLabels(1)).toEqual(['0', '50']);
  rerender(
    <LinkedLineChart
      label="Capture"
      layout="rows"
      channels={[ramp, level, bus]}
      visibleRange={[2, 4]}
    />,
  );
  // The samples 10 to 50 around the view, padded by a tenth of their span.
  expect(rowLabels(0)).toEqual(['10', '50']);
  expect(rowLabels(1)).toEqual(['0', '50']);
});

it('UIC-CHART-15.10 zooms the row under a Ctrl+wheel in the gutter and opens its menu', async () => {
  const ranges = vi.fn<(next: ReadonlyMap<string, ScaleInterval>) => void>();
  const { svg } = renderRows({ allowsYZoom: true, onYRangesChange: ranges });
  const at = gutterOf(0);
  fireEvent.wheel(svg, { clientX: at.x, clientY: at.y, deltaY: -100, ctrlKey: true });
  const next = requireDefined(ranges.mock.lastCall)[0];
  expect([...next.keys()]).toEqual([getYAxisKey(ramp, 'rows')]);

  const user = userEvent.setup();
  const bytes = gutterOf(2);
  await user.pointer({
    keys: '[MouseRight]',
    target: screen.getByRole('group', { name: 'Capture' }),
    coords: { clientX: bytes.x, clientY: bytes.y },
  });
  expect(await screen.findByRole('menuitemradio', { name: 'Decimal' })).toBeVisible();
});

it('UIC-CHART-15.10 keeps the gutter when a row’s labels narrow', () => {
  const { rerender, svg } = renderRows();
  const clip = () => Number(svg.querySelector('clipPath rect')?.getAttribute('x'));
  const wide = clip();
  rerender(<LinkedLineChart label="Capture" layout="rows" channels={[level]} />);
  expect(clip()).toBe(wide);
});
