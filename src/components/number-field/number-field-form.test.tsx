import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { FormEvent, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { NumberField } from './number-field.js';

const units = { unit: 'mm', conversions: { cm: 10 } };

/** Every way a number field takes typed text, at 5, with the number typed over it. */
const variants: Array<[string, ReactNode]> = [
  ['plain', <NumberField key="plain" label="Amount" name="amount" defaultValue={5} />],
  [
    'units',
    <NumberField key="units" label="Amount" name="amount" defaultValue={5} units={units} />,
  ],
  ['radix', <NumberField key="radix" label="Amount" name="amount" defaultValue={5} radix={16} />],
  [
    'decimal',
    <NumberField key="decimal" valueType="decimal" label="Amount" name="amount" defaultValue="5" />,
  ],
];

/** The spinbutton of the text variants, or the plain field's text box. */
function amountInput() {
  return elementOf(
    screen.queryByRole('spinbutton') ?? screen.getByRole('textbox'),
    'HTMLInputElement',
  );
}

function entriesOf(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form));
}

/** Fills the unfocused input as a browser's autofill does: the text, then `input` and `change`. */
function autofill(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('NumberField in a form', () => {
  it.each(variants)(
    'UIC-NUMBER-FIELD-2.1 Enter commits the typed number and submits the form (%s)',
    async (_variant, field) => {
      const user = userEvent.setup();
      const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        return entriesOf(event.currentTarget);
      });
      render(
        <form onSubmit={onSubmit}>
          {field}
          <button type="submit">Send</button>
        </form>,
      );
      await user.click(amountInput());
      await user.keyboard('{Enter}');
      expect(onSubmit).toHaveLastReturnedWith({ amount: '5' });
      await user.clear(amountInput());
      await user.keyboard('8{Enter}');
      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(onSubmit).toHaveLastReturnedWith({ amount: '8' });
    },
  );

  it.each(variants)(
    'UIC-NUMBER-FIELD-2.1 takes the number a browser fills in (%s)',
    (_variant, field) => {
      render(<form aria-label="Order">{field}</form>);
      const form = screen.getByRole<HTMLFormElement>('form');
      autofill(amountInput(), '9');
      expect(entriesOf(form)).toEqual({ amount: '9' });
      autofill(amountInput(), '');
      expect(entriesOf(form)).toEqual({ amount: '' });
    },
  );

  it('UIC-NUMBER-FIELD-2.1 UIC-NUMBER-FIELD-8.5 commits a filled number once, and leaves a typed one to Enter and blur', async () => {
    const user = userEvent.setup();
    const onRange = vi.fn();
    const onCommit = vi.fn();
    render(
      <>
        <NumberField label="Amount" defaultValue={5} onCommit={onCommit} />
        <NumberField range label="Range" defaultValue={[2, 6]} onChange={onRange} />
      </>,
    );
    const [amount, start] = screen.getAllByRole('textbox');
    autofill(elementOf(amount, 'HTMLInputElement'), '9');
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(9);
    autofill(elementOf(start, 'HTMLInputElement'), '4');
    expect(onRange).toHaveBeenCalledExactlyOnceWith([4, 6]);
    await user.click(elementOf(amount, 'HTMLInputElement'));
    await user.keyboard('1');
    expect(onCommit).toHaveBeenCalledTimes(1);
    await user.tab();
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCommit).toHaveBeenLastCalledWith(91);
  });

  it('UIC-NUMBER-FIELD-8.5 submits the ends a range holds while another is typed', async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="Order">
        <NumberField
          range
          label="Hours"
          startName="from"
          endName="to"
          maxValue={10}
          defaultValue={[2, 6]}
        />
        <button type="reset">Reset</button>
      </form>,
    );
    const form = screen.getByRole<HTMLFormElement>('form');
    const start = screen.getByRole('textbox', { name: 'Minimum Hours' });
    await user.clear(start);
    expect(entriesOf(form)).toEqual({ from: '2', to: '6' });
    await user.type(start, '99');
    expect(entriesOf(form)).toEqual({ from: '2', to: '6' });
    await user.keyboard('{Enter}');
    expect(entriesOf(form)).toEqual({ from: '6', to: '6' });
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(entriesOf(form)).toEqual({ from: '2', to: '6' });
    expect(start).toHaveValue('2');
  });
});
