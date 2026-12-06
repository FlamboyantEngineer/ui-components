import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CallbackResult } from '../../core/props.js';
import { alert, confirm, prompt } from './dialog.js';
import { createDialogController, type DialogController } from './dialog-controller.js';
import { DialogHost } from './dialog-host.js';

type Close = (
  controller: DialogController,
  user: ReturnType<typeof userEvent.setup>,
) => CallbackResult;

function openNote(controller: DialogController, onExitComplete: () => void, title = 'Note') {
  let handle!: ReturnType<typeof controller.open<string>>;
  act(() => {
    handle = controller.open<string>({
      title,
      isOutsideDismissDisabled: false,
      onExitComplete,
      content: <p>Plums are ripe.</p>,
      primaryAction: { label: 'Done', onPress: (close) => close() },
    });
  });
  return handle;
}

const closes: Array<[string, Close]> = [
  ['the handle', (controller) => act(() => controller.getSnapshot()[0]?.handle.close())],
  ['Cancel', (_c, user) => user.click(screen.getByRole('button', { name: 'Cancel' }))],
  ['Escape', (_c, user) => user.keyboard('{Escape}')],
  ['the primary action', (_c, user) => user.click(screen.getByRole('button', { name: 'Done' }))],
  ['closeAll', (controller) => act(() => controller.closeAll())],
];

describe('DialogHost closing a controller modal', () => {
  it.each(closes)(
    'UIC-DIALOG-25.4 runs the exit and onExitComplete once when closed by %s',
    async (_case, close) => {
      const user = userEvent.setup();
      const controller = createDialogController();
      render(<DialogHost controller={controller} />);
      const onExitComplete = vi.fn();
      const handle = openNote(controller, onExitComplete);
      await close(controller, user);
      expect(handle.isOpen).toBe(false);
      expect(controller.getSnapshot()).toEqual([]);
      await expect(handle.result).resolves.toBeUndefined();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(onExitComplete).toHaveBeenCalledTimes(1);
    },
  );

  it('UIC-DIALOG-25.4 runs no exit when the host goes away with the modal open', () => {
    const controller = createDialogController();
    const view = render(<DialogHost controller={controller} />);
    const onExitComplete = vi.fn();
    openNote(controller, onExitComplete);
    view.unmount();
    expect(onExitComplete).not.toHaveBeenCalled();
  });

  it('UIC-DIALOG-25.4 returns focus to the modal beneath once the top one closes', async () => {
    const user = userEvent.setup();
    const controller = createDialogController();
    render(<DialogHost controller={controller} />);
    const lower = vi.fn();
    const upper = vi.fn();
    openNote(controller, lower, 'Lower');
    const top = openNote(controller, upper, 'Upper');
    expect(await screen.findByRole('dialog', { name: 'Upper' })).toBeInTheDocument();
    act(() => top.close());
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Upper' })).not.toBeInTheDocument(),
    );
    expect(upper).toHaveBeenCalledTimes(1);
    expect(lower).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Lower' }).contains(document.activeElement)).toBe(
        true,
      ),
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(lower).toHaveBeenCalledTimes(1));
  });

  it.each([
    [
      'confirm',
      'alertdialog',
      (controller: DialogController) => confirm(controller, { title: 'Delete plum?' }),
    ],
    [
      'alert',
      'alertdialog',
      (controller: DialogController) => alert(controller, { title: 'Plum saved' }),
    ],
    [
      'content',
      'dialog',
      (controller: DialogController) => controller.open({ title: 'Plain', content: 'x' }).result,
    ],
    [
      'prompt',
      'dialog',
      (controller: DialogController) => prompt(controller, { title: 'Rename plum', label: 'Name' }),
    ],
  ] as const)(
    'UIC-DIALOG-25.4 plays the exit of a %s modal before it leaves',
    async (_case, role, open) => {
      const user = userEvent.setup();
      const controller = createDialogController();
      render(<DialogHost controller={controller} />);
      let finish!: () => void;
      const exit = new Promise<void>((resolve) => {
        finish = resolve;
      });
      let animations: Array<{ finished: Promise<void>; playState: string }> = [];
      Object.defineProperty(Element.prototype, 'getAnimations', {
        configurable: true,
        value: () => animations,
      });
      try {
        let answer!: Promise<unknown>;
        act(() => {
          answer = open(controller);
        });
        await screen.findByRole(role);
        animations = [{ finished: exit, playState: 'running' }];
        await user.keyboard('{Escape}');
        await answer;
        expect(controller.getSnapshot()).toEqual([]);
        await waitFor(() =>
          expect(document.querySelector('.ui-dialog')).toHaveAttribute('data-exiting', 'true'),
        );
        animations = [];
        await act(async () => {
          finish();
          await exit;
        });
        await waitFor(() => expect(document.querySelector('.ui-dialog')).toBeNull());
      } finally {
        Object.defineProperty(Element.prototype, 'getAnimations', {
          configurable: true,
          value: () => [],
        });
      }
    },
  );
});
