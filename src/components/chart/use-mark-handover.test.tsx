import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { LinkedLineChart } from './linked-line-chart.js';

const channel = {
  id: 'v',
  label: 'Voltage',
  samples: [
    { x: 0, y: 2 },
    { x: 4, y: 1 },
  ],
};

it('UIC-CHART-15.2 hands focus to the next mark after Delete, then the previous one, then the plot', async () => {
  const user = userEvent.setup();
  render(
    <LinkedLineChart
      label="Signals"
      channels={[channel]}
      defaultCursors={[
        { id: 'C', value: 3 },
        { id: 'A', value: 1 },
        { id: 'B', value: 2 },
      ]}
    />,
  );
  const lane = within(screen.getByRole('region', { name: 'Voltage' }));
  lane.getByRole('slider', { name: 'B' }).focus();
  await user.keyboard('{Delete}');
  const next = lane.getByRole('slider', { name: 'C' });
  expect(next).toHaveFocus();
  // The key held on removes one mark, not the ones focus moves on to.
  // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set repeat
  fireEvent.keyDown(next, { key: 'Delete', repeat: true });
  expect(lane.getAllByRole('slider')).toHaveLength(2);
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(await screen.findByRole('menuitem', { name: 'Delete cursor' }));
  await waitFor(() => expect(lane.getByRole('slider', { name: 'A' })).toHaveFocus());
  await user.keyboard('{Shift>}{F10}{/Shift}');
  await user.click(await screen.findByRole('menuitem', { name: 'Delete cursor' }));
  expect(lane.queryByRole('slider')).not.toBeInTheDocument();
  await waitFor(() => expect(lane.getByRole('group', { name: 'Voltage' })).toHaveFocus());
});
