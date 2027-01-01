import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { Announcer } from '../announcer/announcer.js';
import { FieldScopeContext } from '../field/field-scope.js';
import { Form } from '../form/form.js';
import { TextField } from '../text-field/text-field.js';
import { MaskedTextField, type MaskedTextFieldProps } from './masked-text-field.js';

function textbox(name = 'Phone') {
  return screen.getByRole<HTMLInputElement>('textbox', { name });
}

function Phone(props: Partial<MaskedTextFieldProps>) {
  return (
    <form aria-label="Contact">
      <MaskedTextField label="Phone" mask="(999) 999-9999" name="phone" {...props} />
    </form>
  );
}

function formValue(name: string) {
  return new FormData(screen.getByRole<HTMLFormElement>('form')).get(name);
}

function Controlled() {
  const [value, setValue] = useState('');
  return (
    <>
      <MaskedTextField label="Reference" mask="AAA-9999" value={value} onChange={setValue} />
      <button type="button" onClick={() => setValue('xyz9876')}>
        Fill
      </button>
      <output>{value}</output>
    </>
  );
}

describe('MaskedTextField', () => {
  it('UIC-MASKED-TEXT-FIELD-1.1 is a text field with a mask placeholder and a numeric keyboard', () => {
    const { container } = render(<Phone />);
    const root = container.querySelector('.ui-field');
    expect(root).toHaveClass('ui-text-field', 'ui-masked-text-field');
    expect(textbox()).toHaveAttribute('placeholder', '(___) ___-____');
    expect(textbox()).toHaveAttribute('inputmode', 'numeric');
    expectHooksMatchSpec(container, 'MASKED-TEXT-FIELD');
  });

  it('UIC-MASKED-TEXT-FIELD-1.1 runs left to right on a right-to-left page', () => {
    render(
      <UiProvider locale="ar-EG">
        <Phone />
      </UiProvider>,
    );
    expect(textbox()).toHaveAttribute('dir', 'ltr');
  });

  it('UIC-MASKED-TEXT-FIELD-1.2 UIC-MASKED-TEXT-FIELD-1.3 keeps raw characters apart from the formatted text', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const { container } = render(<Phone onChange={onChange} onCommit={onCommit} />);
    await user.type(textbox(), '555a1234');
    expect(textbox()).toHaveValue('(555) 123-4');
    expect(onChange).toHaveBeenLastCalledWith('5551234');
    expect(container.querySelector('.ui-field')).not.toHaveAttribute('data-complete');
    await user.type(textbox(), '567{Enter}');
    expect(textbox()).toHaveValue('(555) 123-4567');
    expect(onCommit).toHaveBeenLastCalledWith('5551234567');
    expect(container.querySelector('.ui-field')).toHaveAttribute('data-complete', 'true');
    expect(formValue('phone')).toBe('5551234567');
  });

  it('UIC-MASKED-TEXT-FIELD-1.4 submits the formatted text on request', async () => {
    const user = userEvent.setup();
    render(<Phone formValue="formatted" defaultValue="5551234567" />);
    expect(formValue('phone')).toBe('(555) 123-4567');
    await user.clear(textbox());
    expect(formValue('phone')).toBe('');
  });

  it('UIC-MASKED-TEXT-FIELD-2.3 accepts a paste with a decimal mask literal', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Phone mask="٢-99" onChange={onChange} />);
    await user.click(textbox());
    await user.paste('٢-٤٧');
    expect(textbox()).toHaveValue('٢-47');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('47');
    expect(formValue('phone')).toBe('47');
  });

  it('UIC-MASKED-TEXT-FIELD-1.3 reports a partial value and accepts an empty one', async () => {
    const user = userEvent.setup();
    render(<Phone />);
    await user.type(textbox(), '555{Enter}');
    expect(textbox()).toHaveAttribute('aria-invalid', 'true');
    expect(textbox()).toHaveAccessibleErrorMessage('Enter the complete value.');
    await user.clear(textbox());
    await user.keyboard('{Enter}');
    expect(textbox()).not.toHaveAttribute('aria-invalid');
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 keeps the caret after the same accepted characters when typing mid-value', async () => {
    const user = userEvent.setup();
    render(<Phone defaultValue="5551234567" />);
    const input = textbox();
    await user.click(input);
    input.setSelectionRange(6, 6);
    await user.keyboard('{Backspace}');
    expect(input).toHaveValue('(551) 234-567');
    expect(input.selectionStart).toBe(3);
    await user.keyboard('9');
    expect(input).toHaveValue('(559) 123-4567');
    expect(input.selectionStart).toBe(4);
  });

  it('UIC-MASKED-TEXT-FIELD-2.2 deletes forward across a literal and replaces a selection', async () => {
    const user = userEvent.setup();
    render(<Phone defaultValue="5551234567" />);
    const input = textbox();
    await user.click(input);
    input.setSelectionRange(4, 4);
    await user.keyboard('{Delete}');
    expect(input).toHaveValue('(555) 234-567');
    expect(input.selectionStart).toBe(4);
    input.setSelectionRange(1, 4);
    await user.keyboard('8');
    expect(input).toHaveValue('(823) 456-7');
  });

  it('UIC-MASKED-TEXT-FIELD-2.3 reads a pasted formatted value and a controlled replacement', async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const input = textbox('Reference');
    expect(input).not.toHaveAttribute('inputmode');
    await user.click(input);
    await user.paste('ab-c 12 34');
    expect(input).toHaveValue('ABC-1234');
    expect(screen.getByRole('status')).toHaveTextContent('ABC1234');
    await user.click(screen.getByRole('button', { name: 'Fill' }));
    expect(input).toHaveValue('XYZ-9876');
    expect(screen.getByRole('status')).toHaveTextContent('xyz9876');
  });

  it('UIC-MASKED-TEXT-FIELD-2.4 undoes and reverts to the committed value', async () => {
    const user = userEvent.setup();
    render(<Phone defaultValue="5551234567" />);
    const input = textbox();
    await user.click(input);
    await user.keyboard('{End}{Backspace}{Backspace}');
    expect(input).toHaveValue('(555) 123-45');
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('(555) 123-4567');
    await user.keyboard('{End}{Backspace}');
    await user.keyboard('{Control>}z{/Control}');
    expect(input).toHaveValue('(555) 123-4567');
  });

  it('UIC-MASKED-TEXT-FIELD-2.4 refuses edits while read-only and submits nothing while disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<Phone defaultValue="5551234567" isReadOnly onChange={onChange} />);
    await user.click(textbox());
    await user.keyboard('{Backspace}1');
    expect(textbox()).toHaveValue('(555) 123-4567');
    expect(onChange).not.toHaveBeenCalled();
    rerender(<Phone defaultValue="5551234567" isDisabled />);
    expect(textbox()).toBeDisabled();
    expect(formValue('phone')).toBeNull();
  });

  it('UIC-MASKED-TEXT-FIELD-1.2 reads a raw value whose characters a literal also spells', () => {
    render(
      <form aria-label="Contact">
        <MaskedTextField label="Code" mask="ID-AAA" name="code" value="ICE" />
        <MaskedTextField label="Line" mask="1-999" name="line" defaultValue="123" />
      </form>,
    );
    expect(screen.getByRole('textbox', { name: 'Code' })).toHaveValue('ID-ICE');
    expect(formValue('code')).toBe('ICE');
    expect(screen.getByRole('textbox', { name: 'Line' })).toHaveValue('1-123');
    expect(formValue('line')).toBe('123');
  });

  it('UIC-MASKED-TEXT-FIELD-1.4 shows the form errors named for it in both form value modes', () => {
    const { container } = render(
      <Form validationErrors={{ name: 'Bad name', phone: 'Bad phone', zip: 'Bad zip' }}>
        <TextField label="Name" name="name" />
        <MaskedTextField label="Phone" mask="999-9999" name="phone" defaultValue="5551234" />
        <MaskedTextField label="Zip" mask="99999" name="zip" formValue="formatted" />
      </Form>,
    );
    const roots = container.querySelectorAll('.ui-field');
    expect([...roots].map((root) => root.getAttribute('data-validation'))).toEqual([
      'invalid',
      'invalid',
      'invalid',
    ]);
    expect(screen.getByText('Bad phone')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Phone' })).toHaveAccessibleDescription(/Bad phone/);
    const data = new FormData(container.querySelector('form') ?? undefined);
    expect(data.getAll('phone')).toEqual(['5551234']);
  });

  it('UIC-MASKED-TEXT-FIELD-1.4 submits no raw value inside a disabled scope', () => {
    render(
      <FieldScopeContext value={{ isDisabled: true }}>
        <Phone defaultValue="5551234567" />
      </FieldScopeContext>,
    );
    expect(textbox()).toBeDisabled();
    expect(formValue('phone')).toBeNull();
  });
  it('UIC-MASKED-TEXT-FIELD-2.1 refuses a key typed into a full mask without a selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Phone defaultValue="5551234567" onChange={onChange} />);
    const input = textbox();
    await user.click(input);
    input.setSelectionRange(2, 2);
    await user.keyboard('9');
    expect(input).toHaveValue('(555) 123-4567');
    expect(input.selectionStart).toBe(2);
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{End}8');
    expect(input).toHaveValue('(555) 123-4567');
    expect(onChange).not.toHaveBeenCalled();
    input.setSelectionRange(2, 3);
    await user.keyboard('9');
    expect(input).toHaveValue('(595) 123-4567');
    expect(onChange).toHaveBeenLastCalledWith('5951234567');
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 refuses a key into a full date or letter mask and inserts into a partial one', async () => {
    const user = userEvent.setup();
    render(
      <>
        <MaskedTextField label="Date" mask="9999-99-99" defaultValue="20240131" />
        <MaskedTextField label="Reference" mask="AAA-9999" defaultValue="ABC1234" />
        <MaskedTextField label="Partial" mask="AAA-9999" defaultValue="ABC123" />
      </>,
    );
    const date = textbox('Date');
    await user.click(date);
    date.setSelectionRange(5, 5);
    await user.keyboard('1');
    expect(date).toHaveValue('2024-01-31');
    const reference = textbox('Reference');
    await user.click(reference);
    reference.setSelectionRange(1, 1);
    await user.keyboard('x');
    expect(reference).toHaveValue('ABC-1234');
    const partial = textbox('Partial');
    await user.click(partial);
    partial.setSelectionRange(5, 5);
    await user.keyboard('9');
    expect(partial).toHaveValue('ABC-1923');
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 refuses a paste longer than the free slots whole and says so', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Announcer>
        <Phone description="Your mobile number" onChange={onChange} />
      </Announcer>,
    );
    const input = textbox();
    await user.click(input);
    await user.paste('+1 (555) 123-4567');
    expect(input).toHaveValue('');
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveAccessibleDescription('Too long for this format. Nothing was pasted.');
    expect(container).toHaveTextContent('Too long for this format. Nothing was pasted.');
    await user.paste('555.123.4567');
    expect(input).toHaveValue('(555) 123-4567');
    expect(onChange).toHaveBeenLastCalledWith('5551234567');
    expect(input).toHaveAccessibleDescription('Your mobile number');
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 takes decimal digits of every script as ASCII digits', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <UiProvider locale="ar-EG">
        <Phone onChange={onChange} />
        <MaskedTextField label="Code" mask="999999" />
      </UiProvider>,
    );
    await user.click(textbox());
    await user.keyboard('٥٥٥');
    await user.paste('１２３४५६७');
    expect(textbox()).toHaveValue('(555) 123-4567');
    expect(onChange).toHaveBeenLastCalledWith('5551234567');
    await user.click(textbox('Code'));
    await user.paste('١٢٣٤٥٦');
    expect(textbox('Code')).toHaveValue('123456');
  });

  it('UIC-MASKED-TEXT-FIELD-2.2 keeps the caret after a literal on Delete', async () => {
    const user = userEvent.setup();
    render(<Phone defaultValue="5551234567" />);
    const input = textbox();
    await user.click(input);
    input.setSelectionRange(1, 1);
    await user.keyboard('{Delete}');
    expect(input).toHaveValue('(551) 234-567');
    expect(input.selectionStart).toBe(1);
    input.setSelectionRange(10, 10);
    await user.keyboard('{Delete}');
    expect(input).toHaveValue('(551) 234-67');
    expect(input.selectionStart).toBe(10);
  });

  it('UIC-MASKED-TEXT-FIELD-2.2 leaves word deletions with Control or Alt to the browser', async () => {
    const user = userEvent.setup();
    render(<Phone defaultValue="5551234567" />);
    const input = textbox();
    const claimed: string[] = [];
    const record = (event: KeyboardEvent) => {
      if (event.defaultPrevented) claimed.push(event.key);
    };
    document.addEventListener('keydown', record);
    await user.click(input);
    for (const [chord, at] of [
      ['{Control>}{Delete}{/Control}', 0],
      ['{Alt>}{Delete}{/Alt}', 0],
      ['{Control>}{Backspace}{/Control}', 6],
      ['{Alt>}{Backspace}{/Alt}', 6],
    ] as const) {
      input.setSelectionRange(at, at);
      await user.keyboard(chord);
    }
    document.removeEventListener('keydown', record);
    expect(claimed).toEqual([]);
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 refuses an edit that would drop characters in a mask of mixed slots', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <MaskedTextField label="Postcode" mask="A9A 9A9" defaultValue="K1A0B1" onChange={onChange} />,
    );
    const input = textbox('Postcode');
    await user.click(input);
    input.setSelectionRange(0, 0);
    await user.keyboard('{Delete}');
    expect(input).toHaveValue('K1A 0B1');
    input.setSelectionRange(1, 1);
    await user.keyboard('{Backspace}');
    expect(input).toHaveValue('K1A 0B1');
    expect(onChange).not.toHaveBeenCalled();
    input.setSelectionRange(7, 7);
    await user.keyboard('{Backspace}');
    expect(input).toHaveValue('K1A 0B');
    expect(onChange).toHaveBeenLastCalledWith('K1A0B');
    // Removing a letter and a digit together keeps every other character in a slot of its kind.
    input.setSelectionRange(0, 2);
    await user.keyboard('{Backspace}');
    expect(input).toHaveValue('A0B');
  });

  it('UIC-MASKED-TEXT-FIELD-2.1 refuses an insertion that would drop the characters after it', async () => {
    const user = userEvent.setup();
    render(<MaskedTextField label="Postcode" mask="A9A 9A9" defaultValue="K1A0" />);
    const input = textbox('Postcode');
    await user.click(input);
    input.setSelectionRange(0, 0);
    await user.keyboard('M');
    expect(input).toHaveValue('K1A 0');
    input.setSelectionRange(5, 5);
    await user.keyboard('b');
    expect(input).toHaveValue('K1A 0B');
  });
});
