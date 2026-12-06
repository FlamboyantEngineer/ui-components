import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type FormEvent, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { NumberField } from '../number-field/number-field.js';
import { ProblemList } from '../problem-list/problem-list.js';
import { TextField } from '../text-field/text-field.js';
import { Form } from './form.js';

const prevent = (event: FormEvent<HTMLFormElement>) => event.preventDefault();

function field(name: string) {
  return screen.getByRole('textbox', { name }).closest('.ui-field');
}

/** A native reset lands once every listener has seen it, after a zero timer. */
async function settle() {
  await act(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, 5);
      }),
  );
}

describe('Form native reset', () => {
  it('UIC-FIELD-2.6 clears the shown errors, touched and dirty state and commits the reset value', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <Form aria-label="Order" validationMode="submit" onSubmit={prevent}>
        <TextField label="Name" name="name" isRequired onCommit={onCommit} />
        <button type="submit">Send</button>
        <button type="reset">Reset</button>
      </Form>,
    );
    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.type(name, 'abc');
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith('abc');
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(field('Name')).toHaveAttribute('data-validation', 'invalid');
    await user.type(name, 'xyz');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await settle();
    expect(name).toHaveValue('');
    expect(field('Name')).not.toHaveAttribute('data-validation', 'invalid');
    expect(field('Name')).not.toHaveAttribute('data-touched');
    expect(field('Name')).not.toHaveAttribute('data-dirty');
    expect(name).not.toHaveAttribute('aria-invalid');
    // Leaving the field committed each edit; the reset commits the mount value once.
    expect(onCommit.mock.calls).toEqual([['abc'], [''], ['xyz'], ['']]);
  });

  it('UIC-FIELD-2.6 shows no required error after a reset in change mode', async () => {
    const user = userEvent.setup();
    render(
      <Form aria-label="Order" validationMode="change" onSubmit={prevent}>
        <TextField label="Name" name="name" isRequired />
        <NumberField label="Quantity" name="quantity" isRequired />
        <button type="reset">Reset</button>
      </Form>,
    );
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'abc');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '3');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await settle();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Quantity' })).toHaveValue('');
    expect(field('Name')).not.toHaveAttribute('data-validation', 'invalid');
    expect(field('Quantity')).not.toHaveAttribute('data-validation', 'invalid');
  });

  it('UIC-FIELD-2.4 UIC-FIELD-2.6 resets a disabled and a read-only field too', async () => {
    const user = userEvent.setup();
    function Locking() {
      const [isLocked, setLocked] = useState(false);
      return (
        <form aria-label="Codes">
          <TextField label="Note" name="note" isDisabled={isLocked} />
          <TextField label="Code" name="code" isReadOnly={isLocked} />
          <button type="button" onClick={() => setLocked(true)}>
            Lock
          </button>
          <button type="reset">Reset</button>
        </form>
      );
    }
    render(<Locking />);
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'abc');
    await user.type(screen.getByRole('textbox', { name: 'Code' }), 'xyz');
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await settle();
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Code' })).toHaveValue('');
    const data = new FormData(screen.getByRole<HTMLFormElement>('form', { name: 'Codes' }));
    expect(data.get('code')).toBe('');
  });
});

describe('Form and read-only fields', () => {
  it('UIC-FORM-1.2 lets a read-only field with an error pass and still lists its error', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(prevent);
    render(
      <Form aria-label="Order" validationBehavior="aria" onSubmit={onSubmit}>
        <TextField label="Name" name="name" isRequired isReadOnly />
        <ProblemList />
        <button type="submit">Send</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveFocus();
    expect(field('Name')).toHaveAttribute('data-validation', 'invalid');
    expect(document.querySelector('.ui-problem-list')).toHaveTextContent('Name');
  });

  it('UIC-FORM-1.2 sends a native form whose invalid fields are all read-only', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(prevent);
    render(
      <Form aria-label="Order" onSubmit={onSubmit}>
        <TextField label="Name" name="name" isRequired isReadOnly />
        <NumberField
          label="Quantity"
          name="quantity"
          defaultValue={12}
          maxValue={10}
          commitBehavior="validate"
          isReadOnly
        />
        <button type="submit">Send</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
