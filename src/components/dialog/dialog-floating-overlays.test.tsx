import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResizeObserverStub } from '../../../test/observers.js';
import { Button } from '../button/button.js';
import { ComboboxField } from '../combobox/combobox.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { SelectField } from '../select-field/select-field.js';
import { Dialog } from './dialog.js';

const options = [
  { id: 'pear', label: 'Pear' },
  { id: 'plum', label: 'Plum' },
];

function renderFloating(children: ReactNode) {
  const user = userEvent.setup();
  const onOpenChange = vi.fn();
  render(
    <Dialog defaultOpen isNonModal title="Notes" onOpenChange={onOpenChange}>
      <p>Nothing here</p>
      {children}
    </Dialog>,
  );
  return { user, onOpenChange };
}

const children: Array<[string, ReactNode, 'listbox' | 'menu' | 'dialog', string]> = [
  ['select', <SelectField key="s" label="Fruit" options={options} />, 'listbox', 'Fruit'],
  ['menu', <DropdownMenu key="m" label="Fruit" items={options} />, 'menu', 'Fruit'],
  [
    'popover',
    <PopoverTrigger key="p">
      <Button>Fruit</Button>
      <Popover title="Fruit">Pears</Popover>
    </PopoverTrigger>,
    'dialog',
    'Fruit',
  ],
];

describe('overlays opened from a non-modal dialog', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(children)(
    'UIC-DIALOG-8.1 closes a %s on a press elsewhere in the dialog, which stays open',
    async (_name, child, role, name) => {
      const { user, onOpenChange } = renderFloating(child);
      const trigger = screen.getByRole('button', { name: /Fruit/ });
      await user.click(trigger);
      expect(await screen.findByRole(role, { name: new RegExp(name) })).toBeInTheDocument();
      await user.click(screen.getByText('Nothing here'));
      await waitFor(() =>
        expect(screen.queryByRole(role, { name: new RegExp(name) })).not.toBeInTheDocument(),
      );
      expect(onOpenChange).not.toHaveBeenCalled();
      if (role === 'listbox') return;
      // Its own trigger still opens and closes it with one press each.
      await user.click(trigger);
      expect(await screen.findByRole(role, { name: new RegExp(name) })).toBeInTheDocument();
      await user.click(trigger);
      await waitFor(() =>
        expect(screen.queryByRole(role, { name: new RegExp(name) })).not.toBeInTheDocument(),
      );
    },
  );

  it('UIC-DIALOG-8.1 closes only the suggestions of a combobox on Escape, and the dialog next', async () => {
    const { user, onOpenChange } = renderFloating(
      <ComboboxField label="Fruit" defaultItems={options} />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Fruit' }));
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('UIC-DIALOG-8.1 leaves a non-modal popover open on a press in the dialog', async () => {
    const { user } = renderFloating(
      <PopoverTrigger>
        <Button>Fruit</Button>
        <Popover title="Fruit" isNonModal>
          Pears
        </Popover>
      </PopoverTrigger>,
    );
    await user.click(screen.getByRole('button', { name: 'Fruit' }));
    await user.click(screen.getByText('Nothing here'));
    expect(screen.getByRole('dialog', { name: 'Fruit' })).toBeInTheDocument();
  });
});
