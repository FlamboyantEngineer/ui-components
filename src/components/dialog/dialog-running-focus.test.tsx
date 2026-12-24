import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { Dialog } from './dialog.js';

it('UIC-DIALOG-5.2 UIC-DIALOG-6.1 keeps the focus on a secondary action the running primary disables', async () => {
  const user = userEvent.setup();
  const request = deferred();
  const save = vi.fn(() => request.promise);
  const discard = vi.fn();
  const close = vi.fn();
  render(
    <Dialog
      title="Changes"
      isOpen
      onOpenChange={close}
      primaryAction={{ label: 'Save', onPress: save }}
      secondaryAction={{ label: 'Discard', onPress: discard }}
    />,
  );
  const secondary = screen.getByRole('button', { name: 'Discard' });
  await act(async () => secondary.focus());
  await user.keyboard('{Control>}{Enter}{/Control}');
  expect(secondary).toHaveFocus();
  expect(secondary).toHaveAttribute('aria-disabled', 'true');
  await user.keyboard('{Control>}{Enter}{/Control}{Enter}');
  expect(save).toHaveBeenCalledOnce();
  expect(discard).not.toHaveBeenCalled();
  await act(async () => {
    request.resolve();
    await request.promise;
  });
  expect(secondary).toHaveFocus();
  expect(secondary).not.toHaveAttribute('aria-disabled');
  await user.keyboard('{Escape}');
  expect(close).toHaveBeenCalledWith(false);
});
