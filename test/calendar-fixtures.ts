import { screen } from '@testing-library/react';
import type { userEvent } from '@testing-library/user-event';

/** Presses the button that opens the calendar of a date and time field. */
export async function openCalendar(user: ReturnType<typeof userEvent.setup>) {
  const [button] = document.getElementsByClassName('ui-date-time-field__button');
  if (!button) throw new Error('no calendar button');
  await user.click(button);
  return screen.getByRole('dialog');
}
