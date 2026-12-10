import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { CallbackResult } from '../../core/props.js';
import { alert, confirm, Dialog, prompt } from './dialog.js';
import {
  createDialogController,
  DIALOG_ENTRY_EXIT_LIMIT_MS,
  type DialogController,
} from './dialog-controller.js';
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

/** A render entry's own retained modal, which closes itself with its own open state. */
function Retained() {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <Dialog title="Draft" keepMounted isOpen={isOpen} onOpenChange={setIsOpen}>
      <textarea aria-label="Note" />
      <button type="button" onClick={() => setIsOpen(false)}>
        Hide
      </button>
    </Dialog>
  );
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

  it('UIC-DIALOG-25.4 closes a render entry whose Dialog passes its own isOpen', async () => {
    const user = userEvent.setup();
    const controller = createDialogController();
    render(<DialogHost controller={controller} />);
    const onApply = vi.fn();
    let handle!: ReturnType<typeof controller.open>;
    act(() => {
      handle = controller.open({
        render: ({ close }) => (
          <Dialog
            isOpen
            title="Filter"
            primaryAction={{
              label: 'Apply',
              onPress: () => {
                onApply();
              },
            }}
            cancelAction={{ label: 'Keep' }}
          >
            <button type="button" onClick={() => close()}>
              Done
            </button>
          </Dialog>
        ),
      });
    });
    await screen.findByRole('dialog', { name: 'Filter' });
    act(() => handle.close());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(controller.getSnapshot()).toEqual([]);
  });

  it('UIC-DIALOG-25.4 UIC-DIALOG-9.2 lets an open entry close its retained Dialog and keep its content', async () => {
    const user = userEvent.setup();
    const controller = createDialogController();
    render(<DialogHost controller={controller} />);
    let handle!: ReturnType<typeof controller.open>;
    act(() => {
      handle = controller.open({ render: () => <Retained /> });
    });
    const note = await screen.findByRole('textbox', { name: 'Note' });
    await user.type(note, 'Pack boots');
    // The Dialog closes itself with its own isOpen; the entry stays listed and open.
    await user.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(handle.isOpen).toBe(true);
    expect(controller.getSnapshot()).toHaveLength(1);
    const overlay = document.querySelector<HTMLElement>('.ui-dialog');
    expect(overlay).toHaveAttribute('inert');
    expect(overlay?.style.visibility).toBe('hidden');
    expect(overlay).not.toHaveAttribute('data-open');
    // The same text area, still mounted inside the hidden dialog, keeps what was typed.
    expect(overlay).toContainElement(note);
    expect(note).toHaveValue('Pack boots');
  });

  it('UIC-DIALOG-25.4 dismisses the entry when a render Dialog with its own onOpenChange closes', async () => {
    const user = userEvent.setup();
    const controller = createDialogController();
    render(<DialogHost controller={controller} />);
    const own = vi.fn();
    let handle!: ReturnType<typeof controller.open>;
    act(() => {
      handle = controller.open({
        render: () => (
          <Dialog isOpen onOpenChange={own} title="Sort">
            Sort by name
          </Dialog>
        ),
      });
    });
    await screen.findByRole('dialog', { name: 'Sort' });
    await user.keyboard('{Escape}');
    expect(own).toHaveBeenCalledWith(false);
    expect(handle.isOpen).toBe(false);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('UIC-DIALOG-25.4 removes a render entry that never reports its exit, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const controller = createDialogController();
    render(<DialogHost controller={controller} />);
    let handle!: ReturnType<typeof controller.open>;
    act(() => {
      handle = controller.open({ render: () => <div role="status">Own modal</div> });
    });
    expect(screen.getByRole('status')).toHaveTextContent('Own modal');
    act(() => handle.close());
    expect(screen.getByRole('status')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument(), {
      timeout: DIALOG_ENTRY_EXIT_LIMIT_MS + 1000,
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('did not call `onExitComplete`'));
    warn.mockRestore();
  });
});
