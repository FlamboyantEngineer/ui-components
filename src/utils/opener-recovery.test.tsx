import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../components/button/button.js';
import { CommandPalette } from '../components/command-palette/command-palette.js';
import { Dialog } from '../components/dialog/dialog.js';
import { DropdownMenu } from '../components/dropdown-menu/dropdown-menu.js';
import { Popover, PopoverTrigger } from '../components/popover/popover.js';

type Outcome = 'disabled' | 'removed' | 'hidden';

/** An opener between two buttons, which what the reader does in its overlay turns off, removes or hides. */
function Page({
  outcome,
  children,
}: {
  outcome: Outcome;
  children: (isDisabled: boolean, finish: () => void) => ReactNode;
}) {
  const [isDone, setDone] = useState(false);
  return (
    <StrictMode>
      <Button>Before</Button>
      {isDone && outcome === 'removed' ? null : (
        <div hidden={isDone && outcome === 'hidden'}>
          {children(isDone && outcome === 'disabled', () => setDone(true))}
        </div>
      )}
      <Button>After</Button>
    </StrictMode>
  );
}

function DialogPage({ outcome }: { outcome: Outcome }) {
  const [isOpen, setOpen] = useState(false);
  const [isDone, setDone] = useState(false);
  return (
    <>
      <Button>Before</Button>
      {isDone && outcome === 'removed' ? null : (
        <div hidden={isDone && outcome === 'hidden'}>
          <Button isDisabled={isDone && outcome === 'disabled'} onPress={() => setOpen(true)}>
            Opener
          </Button>
        </div>
      )}
      <Button>After</Button>
      <Dialog
        title="Archive"
        isOpen={isOpen}
        onOpenChange={setOpen}
        primaryAction={{
          label: 'Do it',
          onPress: () => {
            setDone(true);
            setOpen(false);
          },
        }}
      />
    </>
  );
}

/** A button a command of the palette opened from it turns off or removes. */
function PalettePage({ outcome }: { outcome: Outcome }) {
  const [isDone, setDone] = useState(false);
  return (
    <>
      <Button>Before</Button>
      {isDone && outcome === 'removed' ? null : <Button isDisabled={isDone}>Opener</Button>}
      <Button>After</Button>
      <CommandPalette items={[{ id: 'do', label: 'Do it', onAction: () => setDone(true) }]} />
    </>
  );
}

const overlays = {
  dialog: (outcome: Outcome) => <DialogPage outcome={outcome} />,
  popover: (outcome: Outcome) => (
    <Page outcome={outcome}>
      {(isDisabled, finish) => (
        <PopoverTrigger>
          <Button isDisabled={isDisabled}>Opener</Button>
          <Popover title="Archive">
            {({ close }) => (
              <Button
                onPress={() => {
                  finish();
                  close();
                }}
              >
                Do it
              </Button>
            )}
          </Popover>
        </PopoverTrigger>
      )}
    </Page>
  ),
  menu: (outcome: Outcome) => (
    <Page outcome={outcome}>
      {(isDisabled, finish) => (
        <DropdownMenu
          label="Opener"
          isDisabled={isDisabled}
          items={[{ id: 'do', label: 'Do it', onAction: finish }]}
        />
      )}
    </Page>
  ),
};

const cases = (['dialog', 'popover', 'menu'] as const).flatMap((overlay) =>
  (['disabled', 'removed', 'hidden'] as const).map((outcome) => [overlay, outcome] as const),
);

describe('focus after an overlay whose opener cannot take it back', () => {
  it.each(cases)(
    'UIC-PRIMITIVES-3.7 UIC-DIALOG-3.3 UIC-POPOVER-2.2 UIC-MENU-4.2 moves on from the opener of a %s that its action %s',
    async (overlay, outcome) => {
      const user = userEvent.setup();
      render(overlays[overlay](outcome));
      await user.click(screen.getByRole('button', { name: 'Opener' }));
      const action = await screen.findByRole(overlay === 'menu' ? 'menuitem' : 'button', {
        name: 'Do it',
      });
      action.focus();
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByRole('button', { name: 'After' })).toHaveFocus());
      expect(screen.queryByRole('button', { name: 'Do it' })).not.toBeInTheDocument();
    },
  );

  it.each(['disabled', 'removed'] as const)(
    'UIC-PRIMITIVES-3.7 UIC-COMMAND-PALETTE-1.4 moves on from the focused button that a command %s',
    async (outcome) => {
      const user = userEvent.setup();
      render(<PalettePage outcome={outcome} />);
      await user.click(screen.getByRole('button', { name: 'Opener' }));
      await user.keyboard('{Control>}k{/Control}');
      await user.click(await screen.findByRole('menuitem', { name: 'Do it' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'After' })).toHaveFocus());
    },
  );

  it('UIC-DIALOG-3.3 returns to the opener while it can take focus', async () => {
    const user = userEvent.setup();
    render(<DialogPage outcome="disabled" />);
    await user.click(screen.getByRole('button', { name: 'Opener' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Opener' })).toHaveFocus());
  });
});

/** Closes the inner popover on a held clock, so its focus return is still to come. */
async function closeInner() {
  vi.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(
    <PopoverTrigger>
      <Button>Basket</Button>
      <Popover title="Basket">
        <PopoverTrigger>
          <Button>Options</Button>
          <Popover title="Options">Pears first.</Popover>
        </PopoverTrigger>
      </Popover>
    </PopoverTrigger>,
  );
  await user.click(screen.getByRole('button', { name: 'Basket' }));
  await user.click(screen.getByRole('button', { name: 'Options' }));
  expect(screen.getByRole('dialog', { name: 'Options' })).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Options' })).not.toBeInTheDocument();
  expect(document.body).toHaveFocus();
  return { user, dialog: screen.getByRole('dialog', { name: 'Basket' }) };
}

function settle() {
  act(() => {
    vi.advanceTimersByTime(100);
  });
}

describe('An inner popover closing in a dialog', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('UIC-PRIMITIVES-3.8 returns focus to its opener though the dialog takes it first', async () => {
    const { dialog } = await closeInner();
    act(() => {
      dialog.focus();
    });
    settle();
    expect(screen.getByRole('button', { name: 'Options' })).toHaveFocus();
    // Once focus returned, the dialog can be focused again.
    act(() => {
      dialog.focus();
    });
    expect(dialog).toHaveFocus();
  });

  it('UIC-PRIMITIVES-3.8 leaves focus on the dialog the reader pressed meanwhile', async () => {
    const { user, dialog } = await closeInner();
    await user.pointer({ keys: '[MouseLeft]', target: dialog });
    settle();
    expect(dialog).toHaveFocus();
  });
});
