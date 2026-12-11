import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntersectionObserverStub } from '../../../test/observers.js';
import { Button } from '../button/button.js';
import { Drawer } from '../drawer/drawer.js';
import { Dialog, DialogTrigger } from './dialog.js';
import { createDialogController } from './dialog-controller.js';
import { DialogHost } from './dialog-host.js';

/** A trigger and the confirmation it opens, as a host draws inside its own modal. */
function DeleteTrigger() {
  return (
    <DialogTrigger>
      <Button>Delete</Button>
      <Dialog title="Delete it?" primaryAction={{ label: 'Yes', onPress: (close) => close() }} />
    </DialogTrigger>
  );
}

describe('DialogHost entry claimed by one dialog', () => {
  beforeAll(() => {
    Element.prototype.scrollTo = () => {};
  });

  afterAll(() => {
    // @ts-expect-error -- jsdom has no scrollTo; the stub goes away with the suite.
    delete Element.prototype.scrollTo;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });

  it('UIC-DIALOG-25.4 leaves a trigger dialog inside a Drawer closed until pressed', async () => {
    const user = userEvent.setup();
    const controller = createDialogController();
    render(<DialogHost controller={controller} />);
    act(() => {
      controller.open({
        render: ({ isOpen, onOpenChange }) => (
          <Drawer isOpen={isOpen} onOpenChange={onOpenChange} title="Files">
            <DeleteTrigger />
          </Drawer>
        ),
      });
    });
    await screen.findByRole('dialog', { name: 'Files' });
    expect(screen.queryByRole('dialog', { name: 'Delete it?' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByRole('dialog', { name: 'Delete it?' });
    expect(controller.getSnapshot()).toHaveLength(1);
  });

  it('UIC-DIALOG-25.4 leaves a trigger dialog inside the host own modal closed until pressed', async () => {
    const controller = createDialogController();
    render(<DialogHost controller={controller} />);
    act(() => {
      controller.open({
        render: () => (
          <div role="dialog" aria-label="Own">
            <DeleteTrigger />
          </div>
        ),
      });
    });
    await screen.findByRole('dialog', { name: 'Own' });
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Delete it?' })).not.toBeInTheDocument();
  });

  it('UIC-DIALOG-25.4 keeps the entry when a sibling confirmation closes', async () => {
    const user = userEvent.setup();
    const controller = createDialogController();
    function Pair() {
      const [isAsking, setIsAsking] = useState(true);
      return (
        <>
          <Dialog title="Settings">
            <p>Dark mode</p>
          </Dialog>
          <Dialog
            isOpen={isAsking}
            onOpenChange={setIsAsking}
            title="Discard changes?"
            cancelAction={{ label: 'Keep editing' }}
          />
        </>
      );
    }
    render(<DialogHost controller={controller} />);
    act(() => {
      controller.open({ render: () => <Pair /> });
    });
    await screen.findByRole('dialog', { name: 'Discard changes?', hidden: true });
    await user.click(screen.getByRole('button', { name: 'Keep editing', hidden: true }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Discard changes?', hidden: true }),
      ).not.toBeInTheDocument(),
    );
    expect(controller.getSnapshot()).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Settings', hidden: true })).toBeInTheDocument();
  });
});
