import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, StrictMode, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Button } from '../components/button/button.js';
import { Dialog } from '../components/dialog/dialog.js';
import { DropdownMenu } from '../components/dropdown-menu/dropdown-menu.js';
import { Popover, PopoverTrigger } from '../components/popover/popover.js';

type Outcome = 'disabled' | 'removed';

/** An opener between two buttons, which what the reader does in its overlay turns off or removes. */
function Page({
  outcome,
  children,
}: {
  outcome: Outcome;
  children: (isDone: boolean, finish: () => void) => ReactNode;
}) {
  const [isDone, setDone] = useState(false);
  return (
    <StrictMode>
      <Button>Before</Button>
      {isDone && outcome === 'removed' ? null : children(isDone, () => setDone(true))}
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
        <Button isDisabled={isDone} onPress={() => setOpen(true)}>
          Opener
        </Button>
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

const overlays: Record<string, (outcome: Outcome) => ReactNode> = {
  dialog: (outcome) => <DialogPage outcome={outcome} />,
  popover: (outcome) => (
    <Page outcome={outcome}>
      {(isDone, finish) => (
        <PopoverTrigger>
          <Button isDisabled={isDone}>Opener</Button>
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
  menu: (outcome) => (
    <Page outcome={outcome}>
      {(isDone, finish) => (
        <DropdownMenu
          label="Opener"
          isDisabled={isDone}
          items={[{ id: 'do', label: 'Do it', onAction: finish }]}
        />
      )}
    </Page>
  ),
};

const cases = Object.keys(overlays).flatMap((overlay) =>
  (['disabled', 'removed'] as const).map((outcome) => [overlay, outcome] as const),
);

describe('focus after an overlay whose opener cannot take it back', () => {
  it.each(cases)(
    'UIC-PRIMITIVES-3.7 UIC-DIALOG-3.3 UIC-POPOVER-2.2 UIC-MENU-4.2 moves on from the opener of a %s that its action %s',
    async (overlay, outcome) => {
      const user = userEvent.setup();
      render(overlays[overlay]?.(outcome));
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

  it('UIC-DIALOG-3.3 returns to the opener while it can take focus', async () => {
    const user = userEvent.setup();
    render(<DialogPage outcome="disabled" />);
    await user.click(screen.getByRole('button', { name: 'Opener' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Opener' })).toHaveFocus());
  });
});
