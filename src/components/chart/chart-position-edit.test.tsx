import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { LinkedLineChart } from './linked-line-chart.js';

/** The position's button, apart from the one that renames the cursor. */
const positionButton = /^Edit Cursor A/;

it.each([
  { locale: 'de-DE', end: 1, typed: '0,75', x: 0.75 },
  { locale: 'de-DE', end: 5000, typed: '1.240', x: 1240 },
  { locale: 'en-US', end: 5000, typed: '1,240', x: 1240 },
  { locale: 'fr-FR', end: 5000, typed: '1 240', x: 1240 },
  { locale: 'fr-FR', end: 1, typed: '0.75', x: 0.75 },
  { locale: 'fa-IR', end: 5000, typed: '۱۲۴۰', x: 1240 },
  { locale: 'de-DE', end: 1e-6, typed: '2,5E-7', x: 2.5e-7 },
])(
  'UIC-CHART-15.2 reads $typed in $locale as the position $x',
  async ({ locale, end, typed, x }) => {
    const user = userEvent.setup();
    const change = vi.fn();
    render(
      <UiProvider locale={locale}>
        <LinkedLineChart
          label="Signals"
          channels={[
            {
              id: 'v',
              label: 'Voltage',
              samples: [
                { x: 0, y: 0 },
                { x: end, y: 1 },
              ],
            },
          ]}
          defaultCursors={[{ id: 'A', value: end / 2 }]}
          onCursorsChange={change}
        />
      </UiProvider>,
    );
    const table = within(screen.getByRole('table'));
    await user.click(table.getByRole('button', { name: positionButton }));
    const input = table.getByRole('textbox');
    await user.clear(input);
    await user.type(input, `${typed}{Enter}`);
    expect(change).toHaveBeenLastCalledWith([{ id: 'A', value: x }]);
  },
);

it('UIC-CHART-15.2 refuses a dot decimal where the dot groups thousands', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <UiProvider locale="de-DE">
      <LinkedLineChart
        label="Signals"
        channels={[
          {
            id: 'v',
            label: 'Voltage',
            samples: [
              { x: 0, y: 0 },
              { x: 5000, y: 1 },
            ],
          },
        ]}
        defaultCursors={[{ id: 'A', value: 1 }]}
        onCursorsChange={change}
      />
    </UiProvider>,
  );
  const table = within(screen.getByRole('table'));
  await user.click(table.getByRole('button', { name: positionButton }));
  const input = table.getByRole('textbox');
  await user.clear(input);
  await user.type(input, '1.24{Enter}');
  expect(await screen.findByText(/^Enter a position from 0 to 5\.000/)).toBeVisible();
  expect(change).not.toHaveBeenCalled();
});
