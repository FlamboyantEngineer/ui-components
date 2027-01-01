import { render, screen, within } from '@testing-library/react';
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
  yScale: 'log',
  yRange: [1, 1000],
  samples: Array.from({ length: 11 }, (_, x) => ({ x, y: 10 })),
};
const mode: LinkedChartChannel = {
  id: 'mode',
  label: 'Mode',
  states: [{ label: 'Off' }, { label: 'On' }],
  samples: [{ x: 0, y: 0 }],
};

type Ranges = ReadonlyMap<string, ScaleInterval>;

function renderRows(props: Partial<LinkedLineChartProps> = {}) {
  render(
    <LinkedLineChart label="Capture" layout="rows" channels={[ramp, level, mode]} {...props} />,
  );
  const svg = requireDefined(document.querySelector<SVGSVGElement>('svg.ui-chart__plot'));
  // jsdom lays nothing out: the plot sits at the page origin at its drawing size.
  const [, , width = 0, height = 0] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
}

/** Opens the menu of the row at `index` from its gutter. */
async function openRowMenu(user: ReturnType<typeof userEvent.setup>, index: number) {
  const names = document.querySelectorAll('.ui-linked-line-chart__row-name');
  await user.pointer({
    keys: '[MouseRight]',
    target: screen.getByRole('group', { name: 'Capture' }),
    coords: { clientX: 2, clientY: Number(names[index]?.getAttribute('y')) },
  });
  return screen.findByRole('menu');
}

async function openRange(user: ReturnType<typeof userEvent.setup>, index: number) {
  const menu = await openRowMenu(user, index);
  await user.click(within(menu).getByRole('menuitem', { name: 'Set range…' }));
  return screen.findByRole('dialog', { name: 'Set range' });
}

it('UIC-CHART-15.11 sets an axis range without zoom or pan, from the selected minimum', async () => {
  const onYRangesChange = vi.fn<(next: Ranges) => void>();
  renderRows({ onYRangesChange });
  const user = userEvent.setup();
  const dialog = await openRange(user, 0);
  expect(dialog).toHaveAccessibleDescription('The visible range of the Ramp (V) axis.');
  const minimum = within(dialog).getByRole('textbox', { name: 'Minimum' });
  expect(minimum).toHaveFocus();
  expect(minimum).toHaveProperty('selectionStart', 0);
  expect(minimum).toHaveProperty('selectionEnd', minimum.getAttribute('value')?.length);
  await user.keyboard('5');
  await user.click(within(dialog).getByRole('textbox', { name: 'Maximum' }));
  await user.keyboard('{Control>}a{/Control}60');
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const ranges = requireDefined(onYRangesChange.mock.lastCall)[0];
  expect(ranges.get(getYAxisKey(ramp, 'rows'))).toEqual([5, 60]);
});

it('UIC-CHART-15.11 applies the typed draft on Control+Enter and an untouched bound unrounded', async () => {
  const onYRangesChange = vi.fn<(next: Ranges) => void>();
  renderRows({ onYRangesChange, visibleRange: [1, 3] });
  const user = userEvent.setup();
  const dialog = await openRange(user, 0);
  const maximum = within(dialog).getByRole('textbox', { name: 'Maximum' });
  const shownMaximum = Number(maximum.getAttribute('value'));
  await user.keyboard('12.5{Control>}{Enter}{/Control}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const [low, high] = requireDefined(
    requireDefined(onYRangesChange.mock.lastCall)[0].get(getYAxisKey(ramp, 'rows')),
  );
  expect(low).toBe(12.5);
  // The fitted top: the samples 0 to 40 around the view, padded by a tenth of their span.
  expect(high).toBe(44);
  expect(high).toBeCloseTo(shownMaximum);
});

it('UIC-CHART-15.11 applies the bounds on Enter in a field', async () => {
  const onYRangesChange = vi.fn<(next: Ranges) => void>();
  renderRows({ onYRangesChange });
  const user = userEvent.setup();
  await openRange(user, 0);
  await user.keyboard('5{Tab}{Control>}a{/Control}60{Enter}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const ranges = requireDefined(onYRangesChange.mock.lastCall)[0];
  expect(ranges.get(getYAxisKey(ramp, 'rows'))).toEqual([5, 60]);
});

it('UIC-CHART-15.11 disables Apply with the reason while the range cannot apply', async () => {
  const onYRangesChange = vi.fn<(next: Ranges) => void>();
  renderRows({ onYRangesChange });
  const user = userEvent.setup();
  let dialog = await openRange(user, 0);
  const apply = () => within(dialog).getByRole('button', { name: 'Apply' });
  await user.keyboard('{Backspace}{Tab}');
  expect(apply()).toBeDisabled();
  expect(within(dialog).getByText('Enter a minimum and a maximum.')).toBeVisible();
  await user.click(within(dialog).getByRole('textbox', { name: 'Minimum' }));
  await user.keyboard('500{Tab}');
  expect(apply()).toBeDisabled();
  expect(within(dialog).getByText('The minimum must be below the maximum.')).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  dialog = await openRange(user, 1);
  await user.keyboard('0{Tab}');
  expect(apply()).toBeDisabled();
  expect(within(dialog).getByText('A logarithmic axis starts above zero.')).toBeVisible();
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(onYRangesChange).not.toHaveBeenCalled();
});

it('UIC-CHART-15.9 offers Set range on amplitude axes only and opens the plot menu elsewhere', async () => {
  renderRows();
  const user = userEvent.setup();
  const menu = await openRowMenu(user, 0);
  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual(['Set range…', 'Reset axis']);
  await user.keyboard('{Escape}');
  const stateMenu = await openRowMenu(user, 2);
  expect(within(stateMenu).queryByRole('menuitem', { name: 'Set range…' })).not.toBeInTheDocument();
  expect(within(stateMenu).queryByRole('menuitem', { name: 'Reset axis' })).not.toBeInTheDocument();
});

it('UIC-CHART-15.11 fills the bounds of an axis of tiny values with their figures, not 0', async () => {
  const tiny: LinkedChartChannel = {
    id: 'tiny',
    label: 'Tiny',
    yRange: [1e-25, 5e-25],
    samples: Array.from({ length: 11 }, (_, x) => ({ x, y: 1e-25 + x * 4e-26 })),
  };
  const onYRangesChange = vi.fn<(next: Ranges) => void>();
  renderRows({ onYRangesChange, channels: [tiny] });
  const user = userEvent.setup();
  const dialog = await openRange(user, 0);
  const minimum = within(dialog).getByRole('textbox', { name: 'Minimum' });
  const maximum = within(dialog).getByRole('textbox', { name: 'Maximum' });
  expect(minimum).toHaveValue('0.0000000000000000000000001');
  expect(maximum).toHaveValue('0.0000000000000000000000005');
  await user.click(maximum);
  await user.keyboard('{Control>}a{/Control}0.000000000000000000000001');
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
  const ranges = requireDefined(onYRangesChange.mock.lastCall)[0];
  expect(ranges.get(getYAxisKey(tiny, 'rows'))).toEqual([1e-25, 1e-24]);
});
