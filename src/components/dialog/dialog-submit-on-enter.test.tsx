import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Combobox } from '../combobox/combobox.js';
import { NumberField } from '../number-field/number-field.js';
import { SearchField } from '../search-field/search-field.js';
import { TextField } from '../text-field/text-field.js';
import { Dialog } from './dialog.js';

const fruit = [
  { id: 'apple', label: 'Apple' },
  { id: 'pear', label: 'Pear' },
];

describe('Dialog submit on Enter (UIC-DIALOG-6.4)', () => {
  it('UIC-DIALOG-6.4 runs the primary action with plain Enter in a one-line field, once', async () => {
    const user = userEvent.setup();
    const save = vi.fn();
    render(
      <Dialog title="Rename" isOpen submitOnEnter primaryAction={{ label: 'Save', onPress: save }}>
        <TextField label="Name" />
        <NumberField label="Copies" defaultValue={1} />
        <TextField label="Notes" multiline />
        <SearchField label="Find" />
      </Dialog>,
    );
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Report{Enter}');
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
    await user.clear(screen.getByRole('textbox', { name: 'Copies' }));
    await user.type(screen.getByRole('textbox', { name: 'Copies' }), '3{Enter}');
    expect(save).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('textbox', { name: 'Copies' })).toHaveValue('3');
    // A multiline text and a search field keep Enter.
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), 'one{Enter}two');
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('one\ntwo');
    await user.type(screen.getByRole('searchbox', { name: 'Find' }), 'x{Enter}');
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('UIC-DIALOG-6.4 leaves Enter to an open list, a form in the dialog and a dialog without it', async () => {
    const user = userEvent.setup();
    const save = vi.fn();
    const submit = vi.fn();
    const { rerender } = render(
      <Dialog title="Pick" isOpen submitOnEnter primaryAction={{ label: 'Save', onPress: save }}>
        <Combobox aria-label="Fruit" items={fruit} />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <TextField label="Inside a form" />
        </form>
      </Dialog>,
    );
    const combobox = screen.getByRole('combobox', { name: 'Fruit' });
    await user.type(combobox, 'Ap');
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(combobox).toHaveValue('Apple');
    expect(save).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox', { name: 'Inside a form' }), 'x{Enter}');
    expect(submit).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    rerender(
      <Dialog title="Pick" isOpen primaryAction={{ label: 'Save', onPress: save }}>
        <TextField label="Name" />
      </Dialog>,
    );
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'x{Enter}');
    expect(save).not.toHaveBeenCalled();
  });

  it('UIC-DIALOG-6.4 does nothing while the primary action is disabled', async () => {
    const user = userEvent.setup();
    const save = vi.fn();
    render(
      <Dialog
        title="Rename"
        isOpen
        submitOnEnter
        primaryAction={{ label: 'Save', onPress: save, isDisabled: true }}
      >
        <TextField label="Name" />
      </Dialog>,
    );
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'x{Enter}');
    expect(save).not.toHaveBeenCalled();
  });
});
