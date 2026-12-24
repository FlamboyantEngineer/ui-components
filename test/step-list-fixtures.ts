import { screen } from '@testing-library/react';
import type { userEvent } from '@testing-library/user-event';

/** Chooses the action called `name` from the menu of step `number`. */
export async function runStepAction(
  user: ReturnType<typeof userEvent.setup>,
  number: number,
  name: string,
) {
  await user.click(screen.getByRole('button', { name: `Actions for step ${number}` }));
  await user.click(await screen.findByRole('menuitem', { name }));
}
