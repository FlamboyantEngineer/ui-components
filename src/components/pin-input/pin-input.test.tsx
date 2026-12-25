import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { startTransition, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { elementOf, fieldOf, htmlElement } from '../../../test/elements.js';
import { chooseFieldMenuItem } from '../../../test/field-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { expectRootProps } from '../../../test/root-props.js';
import { deepActive, inShadow, ShadowHost } from '../../../test/shadow-fixtures.js';
import { UiProvider } from '../../core/provider.js';
import { FieldMenus } from '../field/menus/index.js';
import { Form } from '../form/form.js';
import { PinInput, type PinInputProps } from './pin-input.js';

function cells() {
  return screen.getAllByRole<HTMLInputElement>('textbox');
}

function values() {
  return cells().map((cell) => cell.value);
}

function focusedIndex() {
  return cells().indexOf(elementOf(document.activeElement, 'HTMLInputElement'));
}

function message(container: HTMLElement) {
  return container.querySelector('.ui-field__message')?.textContent;
}

/** A code whose committed value is the caller's, as when a form saves it. */
function SavedCode(props: Omit<PinInputProps, 'label' | 'length'>) {
  const [saved, setSaved] = useState('1234');
  return (
    <>
      <PinInput label="Code" length={4} committedValue={saved} onCommit={setSaved} {...props} />
      <output>{saved}</output>
    </>
  );
}

const masked = () => [...document.querySelectorAll<HTMLInputElement>('.ui-pin-input__cell')];

function Upper() {
  const [code, setCode] = useState('');
  return (
    <PinInput
      label="Code"
      length={3}
      type="alphabetic"
      value={code}
      onChange={(next) => setCode(next.toUpperCase())}
    />
  );
}

describe('PinInput', () => {
  it('UIC-PIN-INPUT-1.1 is a field around a group of cells that starts empty', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<PinInput label="Code" length={4} onChange={onChange} />);
    expect(fieldOf(container)).toHaveClass('ui-field', 'ui-pin-input');
    const group = screen.getByRole('group', { name: 'Code' });
    expect(group).toHaveClass('ui-pin-input__group');
    expect(within(group).getAllByRole('textbox')).toHaveLength(4);
    expect(values()).toEqual(['', '', '', '']);
    expect(fieldOf(container)).not.toHaveAttribute('data-complete');
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('12');
    expect(onChange).toHaveBeenLastCalledWith('12');
    expect(cells().map((cell) => cell.hasAttribute('data-filled'))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    await user.keyboard('34');
    expect(fieldOf(container)).toHaveAttribute('data-complete', 'true');
    expectHooksMatchSpec(container, 'PIN-INPUT', { slots: ['group', 'cell'] });
    expectHooksMatchSpec(container, 'FIELD', { slots: ['label', 'control', 'message'] });
  });

  it('UIC-PIN-INPUT-1.2 names the group and each cell and describes the cells', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <PinInput id="code" label="Code" length={3} description="Sent by message." isRequired />,
    );
    expect(cells().map((cell) => cell.getAttribute('aria-label'))).toEqual([
      'Character 1 of 3',
      'Character 2 of 3',
      'Character 3 of 3',
    ]);
    for (const cell of cells()) {
      expect(cell).toHaveAttribute('aria-required', 'true');
      expect(cell).toHaveAttribute('aria-invalid', 'true');
      expect(cell).toHaveAttribute('aria-errormessage', 'code-message');
      expect(cell).toHaveAccessibleDescription('Sent by message. A value is required.');
    }
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-invalid', 'true');
    await user.click(screen.getByText('Code'));
    expect(focusedIndex()).toBe(0);
    rerender(<PinInput id="code" label="Code" labelLayout="control-only" length={3} isDisabled />);
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-disabled', 'true');
    for (const cell of cells()) expect(cell).toBeDisabled();
    rerender(<PinInput id="code" label="Code" length={3} isReadOnly />);
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('data-readonly', 'true');
    expectHooksMatchSpec(container, 'PIN-INPUT', { slots: ['group', 'cell'] });
  });

  it('UIC-PIN-INPUT-1.3 takes only the characters of its type', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<PinInput label="Code" length={4} />);
    expect(cells()[0]).toHaveAttribute('inputmode', 'numeric');
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('a1-b2');
    expect(values()).toEqual(['1', '2', '', '']);
    unmount();
    const { unmount: next } = render(<PinInput label="Code" length={4} type="alphabetic" />);
    expect(cells()[0]).toHaveAttribute('inputmode', 'text');
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('a1B2');
    expect(values()).toEqual(['a', 'B', '', '']);
    next();
    render(<PinInput label="Code" length={4} type="alphanumeric" />);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('a1-B');
    expect(values()).toEqual(['a', '1', 'B', '']);
  });

  it('UIC-PIN-INPUT-1.4 masks the characters and shows a placeholder in empty cells', () => {
    const { container } = render(
      <PinInput label="Code" length={3} isConcealed placeholder="○" defaultValue="1" />,
    );
    const masked = [...container.querySelectorAll('.ui-pin-input__cell')];
    expect(masked).toHaveLength(3);
    for (const cell of masked) {
      expect(cell).toHaveAttribute('type', 'password');
      expect(cell).toHaveAttribute('placeholder', '○');
    }
    expect(masked[0]).toHaveValue('1');
  });

  it('UIC-PIN-INPUT-1.9 draws hidden separators between cells without changing typing', async () => {
    const user = userEvent.setup();
    const { container } = render(<PinInput label="Code" length={6} separators={[0, 3, 6]} />);
    const group = screen.getByRole('group', { name: 'Code' });
    const order = [...group.children].map((part) =>
      part.classList.contains('ui-pin-input__separator') ? '-' : 'c',
    );
    expect(order.join('')).toBe('ccc-ccc');
    expect(group.querySelector('.ui-pin-input__separator')).toHaveAttribute('aria-hidden', 'true');
    await user.click(elementOf(cells()[0], 'HTMLInputElement'));
    await user.keyboard('123456');
    expect(values()).toEqual(['1', '2', '3', '4', '5', '6']);
    expectHooksMatchSpec(container, 'PIN-INPUT', { slots: ['separator'] });
  });

  it('UIC-PIN-INPUT-1.5 puts the autocomplete hint on the first cell and spreads autofill', () => {
    const onComplete = vi.fn();
    render(
      <PinInput label="Code" length={4} autoComplete="one-time-code" onComplete={onComplete} />,
    );
    expect(cells().map((cell) => cell.getAttribute('autocomplete'))).toEqual([
      'one-time-code',
      'off',
      'off',
      'off',
    ]);
    for (const cell of cells()) {
      expect(cell).toHaveAttribute('spellcheck', 'false');
      expect(cell).toHaveAttribute('autocapitalize', 'off');
      expect(cell).toHaveAttribute('autocorrect', 'off');
    }
    // eslint-disable-next-line testing-library/prefer-user-event -- autofill writes the whole value in one change event; user-event types per character and its paste reaches onPaste instead
    fireEvent.change(htmlElement(cells()[0]), { target: { value: '4821' } });
    expect(values()).toEqual(['4', '8', '2', '1']);
    expect(onComplete).toHaveBeenCalledWith('4821');
  });

  it('UIC-PIN-INPUT-1.5 reads autofill in a filled cell whole and typing beside a character by its data', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onCommit = vi.fn();
    const { rerender } = render(
      <PinInput
        key="a"
        label="Code"
        length={2}
        defaultValue="11"
        onComplete={onComplete}
        onCommit={onCommit}
      />,
    );
    const autofill = (index: number, value: string) =>
      // eslint-disable-next-line testing-library/prefer-user-event -- autofill replaces the cell's text in one input event with no typed data; user-event types per character
      fireEvent.input(htmlElement(cells()[index]), {
        target: { value },
        inputType: 'insertReplacementText',
      });
    autofill(0, '23');
    expect(values()).toEqual(['2', '3']);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('23');
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('23');
    // Autofill whose text starts or ends with the cell's character still counts whole.
    autofill(0, '21');
    expect(values()).toEqual(['2', '1']);
    autofill(0, '12');
    expect(values()).toEqual(['1', '2']);
    expect(onComplete.mock.calls).toEqual([['23'], ['21'], ['12']]);
    // An empty cell takes autofill whole too.
    rerender(<PinInput key="b" label="Code" length={2} onComplete={onComplete} />);
    autofill(0, '45');
    expect(values()).toEqual(['4', '5']);
    expect(onComplete).toHaveBeenLastCalledWith('45');
    // Typing with the caret before or after a cell's character writes only the typed one.
    rerender(<PinInput key="c" label="Code" length={2} defaultValue="11" />);
    await user.type(htmlElement(cells()[0]), '7', {
      initialSelectionStart: 1,
      initialSelectionEnd: 1,
    });
    expect(values()).toEqual(['7', '1']);
    await user.type(htmlElement(cells()[0]), '8', {
      initialSelectionStart: 0,
      initialSelectionEnd: 0,
    });
    expect(values()).toEqual(['8', '1']);
  });

  it('UIC-PIN-INPUT-1.6 submits the joined value under its name, and nothing while disabled', async () => {
    const user = userEvent.setup();
    let submitted: FormDataEntryValue[] = [];
    const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      submitted = new FormData(event.currentTarget).getAll('code');
    };
    const { rerender } = render(
      <Form aria-label="Verify" onSubmit={onSubmit}>
        <PinInput label="Code" length={4} name="code" defaultValue="1234" />
        <button type="submit">Verify</button>
      </Form>,
    );
    for (const cell of cells()) expect(cell).not.toHaveAttribute('name');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(submitted).toEqual(['1234']);
    rerender(
      <Form aria-label="Verify" onSubmit={onSubmit}>
        <PinInput label="Code" length={4} name="code" defaultValue="1234" isDisabled />
        <button type="submit">Verify</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(submitted).toEqual([]);
  });

  it('UIC-PIN-INPUT-1.6 UIC-FIELD-2.6 puts the first code back on a native form reset', async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="Verify">
        <PinInput label="Code" length={4} name="code" defaultValue="1" />
        <button type="reset">Reset</button>
      </form>,
    );
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Verify' });
    await user.click(htmlElement(cells()[1]));
    await user.keyboard('2');
    expect(new FormData(form).get('code')).toBe('12');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(new FormData(form).get('code')).toBe('1'));
    expect(values()).toEqual(['1', '', '', '']);
  });

  it('UIC-PIN-INPUT-1.7 UIC-PIN-INPUT-2.3 refuses edits while read-only but still moves, except on composing keys', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PinInput label="Code" length={4} defaultValue="123" isReadOnly onChange={onChange} />);
    for (const cell of cells()) expect(cell).toHaveAttribute('readonly');
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('9{Backspace}');
    await user.paste('77');
    expect(values()).toEqual(['1', '2', '3', '']);
    expect(onChange).not.toHaveBeenCalled();
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    fireEvent.keyDown(htmlElement(cells()[0]), { key: 'ArrowRight', isComposing: true });
    expect(focusedIndex()).toBe(0);
    await user.keyboard('{ArrowRight}');
    expect(focusedIndex()).toBe(1);
  });

  it('UIC-PIN-INPUT-1.8 forwards the class name, data attributes and id to its root', () => {
    const root = expectRootProps(
      (props) => <PinInput {...props} label="Code" length={4} />,
      'ui-pin-input',
      'PIN-INPUT',
    );
    expect(root).toHaveClass('ui-field');
    expect(cells()[0]).toHaveAttribute('id', 'caller-id-control');
  });

  it('UIC-PIN-INPUT-2.1 advances as characters are typed and replaces a focused character', async () => {
    const user = userEvent.setup();
    render(<PinInput label="Code" length={4} />);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('1');
    expect(focusedIndex()).toBe(1);
    await user.keyboard('234');
    expect(values()).toEqual(['1', '2', '3', '4']);
    expect(focusedIndex()).toBe(3);
    await user.click(htmlElement(cells()[1]));
    expect(cells()[1]?.selectionStart).toBe(0);
    expect(cells()[1]?.selectionEnd).toBe(1);
    await user.keyboard('9');
    expect(values()).toEqual(['1', '9', '3', '4']);
    expect(focusedIndex()).toBe(2);
    await user.keyboard('3');
    expect(focusedIndex()).toBe(3);
    cells()[1]?.focus();
    cells()[1]?.setSelectionRange(1, 1);
    await user.keyboard('5');
    expect(values()).toEqual(['1', '5', '3', '4']);
  });

  it('UIC-PIN-INPUT-2.1 advances inside a shadow root', () => {
    render(
      <ShadowHost name="page">
        <PinInput label="Code" length={4} />
      </ShadowHost>,
    );
    const [first, second] = inShadow('page').getAllByRole('textbox');
    act(() => first?.focus());
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event's typing does not reach a React input inside a shadow root
    fireEvent.change(htmlElement(first), { target: { value: '1' } });
    expect(deepActive()).toBe(second);
  });

  it('UIC-PIN-INPUT-2.1 follows a value the caller changes and stays put when it refuses one', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Upper />);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('ab');
    expect(values()).toEqual(['A', 'B', '']);
    expect(focusedIndex()).toBe(2);
    unmount();
    const { rerender } = render(<PinInput label="Code" length={3} value="" onChange={() => {}} />);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('1');
    expect(values()).toEqual(['', '', '']);
    expect(focusedIndex()).toBe(0);
    await user.tab();
    rerender(<PinInput label="Code" length={3} value="12" onChange={() => {}} />);
    expect(document.body).toHaveFocus();
  });

  it('UIC-PIN-INPUT-2.1 keeps composed text in its cell until the composition ends', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onComplete = vi.fn();
    render(
      <PinInput
        label="Code"
        length={2}
        type="alphabetic"
        onChange={onChange}
        onComplete={onComplete}
      />,
    );
    const first = htmlElement(cells()[0]);
    await user.click(first);

    fireEvent.compositionStart(first);
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot compose with an input method
    fireEvent.input(first, { target: { value: 'k' }, isComposing: true });
    expect(values()).toEqual(['k', '']);
    expect(focusedIndex()).toBe(0);
    expect(onChange).not.toHaveBeenCalled();
    // A cancelled composition puts the cell's character back.

    fireEvent.compositionEnd(first, { data: '' });
    expect(values()).toEqual(['', '']);
    expect(onChange).not.toHaveBeenCalled();
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot compose with an input method
    fireEvent.input(first, { target: { value: 'k' }, isComposing: true });

    fireEvent.compositionEnd(first, { data: 'k' });
    expect(values()).toEqual(['k', '']);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('k');
    expect(focusedIndex()).toBe(1);
    await user.keyboard('m');
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('km');
  });

  it('UIC-PIN-INPUT-2.2 erases and moves back with Backspace, closing gaps', async () => {
    const user = userEvent.setup();
    render(<PinInput label="Code" length={4} defaultValue="12" />);
    await user.click(htmlElement(cells()[2]));
    await user.keyboard('{Backspace}');
    expect(values()).toEqual(['1', '', '', '']);
    expect(focusedIndex()).toBe(1);
    await user.keyboard('234');
    await user.click(htmlElement(cells()[1]));
    await user.keyboard('{Backspace}');
    expect(values()).toEqual(['1', '3', '4', '']);
    expect(focusedIndex()).toBe(0);
    await user.keyboard('{Backspace}{Backspace}');
    expect(values()).toEqual(['4', '', '', '']);
    expect(focusedIndex()).toBe(0);
  });

  it('UIC-PIN-INPUT-2.8 removes a character deleted or cut natively and keeps focus on its cell', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onComplete = vi.fn();
    render(
      <form aria-label="Verify">
        <PinInput
          label="Code"
          length={4}
          name="code"
          defaultValue="1234"
          onChange={onChange}
          onComplete={onComplete}
        />
      </form>,
    );
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Verify' });
    await user.click(htmlElement(cells()[1]));
    await user.keyboard('{Delete}');
    expect(values()).toEqual(['1', '3', '4', '']);
    expect(onChange).toHaveBeenLastCalledWith('134');
    expect(new FormData(form).get('code')).toBe('134');
    expect(focusedIndex()).toBe(1);
    await user.click(htmlElement(cells()[0]));
    await user.cut();
    expect(values()).toEqual(['3', '4', '', '']);
    expect(focusedIndex()).toBe(0);
    await user.click(htmlElement(cells()[2]));
    expect(focusedIndex()).toBe(2);
    await user.keyboard('{Delete}');
    expect(values()).toEqual(['3', '4', '', '']);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('UIC-PIN-INPUT-2.8 deletes from masked cells, erases once with Backspace and refuses while read-only', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <PinInput label="Code" length={4} defaultValue="1234" isConcealed />,
    );
    await user.click(htmlElement(masked()[3]));
    await user.keyboard('{Delete}');
    expect(masked().map((cell) => cell.value)).toEqual(['1', '2', '3', '']);
    await user.click(htmlElement(masked()[1]));
    await user.keyboard('{Backspace}');
    expect(masked().map((cell) => cell.value)).toEqual(['1', '3', '', '']);
    rerender(<PinInput label="Code" length={4} defaultValue="1234" isConcealed isReadOnly />);
    await user.click(htmlElement(masked()[0]));
    await user.keyboard('{Delete}');
    expect(masked().map((cell) => cell.value)).toEqual(['1', '3', '', '']);
  });

  it('UIC-PIN-INPUT-2.3 moves with the arrows, Home and End and keeps one cell in the tab order', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <PinInput label="Code" length={4} defaultValue="12" />
        <button type="button">After</button>
      </>,
    );
    expect(cells().map((cell) => cell.tabIndex)).toEqual([-1, -1, 0, -1]);
    await user.click(htmlElement(cells()[3]));
    expect(focusedIndex()).toBe(2);
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(focusedIndex()).toBe(0);
    await user.keyboard('{ArrowLeft}');
    expect(focusedIndex()).toBe(0);
    await user.keyboard('{End}');
    expect(focusedIndex()).toBe(2);
    await user.keyboard('{ArrowRight}');
    expect(focusedIndex()).toBe(2);
    await user.keyboard('{Home}{ArrowRight}');
    expect(focusedIndex()).toBe(1);
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(focusedIndex()).toBe(2);
  });

  it('UIC-PIN-INPUT-2.3 runs its cells and arrow keys left to right in a right-to-left page', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="he-IL">
        <div dir="rtl">
          <PinInput label="Code" length={4} defaultValue="123" description="Sent by message" />
        </div>
      </UiProvider>,
    );
    expect(screen.getByRole('group', { name: 'Code' })).toHaveAttribute('dir', 'ltr');
    const description = screen.getByText('Sent by message');
    expect(description.closest('[dir="ltr"]')).toBeNull();
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('{ArrowRight}');
    expect(focusedIndex()).toBe(1);
    await user.keyboard('{ArrowLeft}');
    expect(focusedIndex()).toBe(0);
  });

  it('UIC-PIN-INPUT-1.3 takes decimal digits of every script as ASCII digits', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <UiProvider locale="ar-EG">
        <PinInput label="Code" length={6} onChange={onChange} />
        <PinInput label="Second code" length={6} />
      </UiProvider>,
    );
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('١٢٣');
    await user.paste('４５６');
    expect(values().slice(0, 6)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(onChange).toHaveBeenLastCalledWith('123456');
    await user.click(htmlElement(cells()[6]));
    await user.paste('١٢٣٤٥٦');
    expect(values().slice(6)).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('UIC-PIN-INPUT-2.4 fills the cells from the focused one with pasted characters', async () => {
    const user = userEvent.setup();
    render(<PinInput label="Code" length={6} defaultValue="123456" />);
    await user.click(htmlElement(cells()[2]));
    await user.paste('9 9');
    expect(values()).toEqual(['1', '2', '9', '9', '5', '6']);
    expect(focusedIndex()).toBe(4);
    await user.paste('87654');
    expect(values()).toEqual(['1', '2', '9', '9', '8', '7']);
    expect(focusedIndex()).toBe(5);
    await user.paste('--');
    expect(values()).toEqual(['1', '2', '9', '9', '8', '7']);
  });

  it('UIC-PIN-INPUT-2.4 UIC-PIN-INPUT-2.5 replaces a full code with a whole one pasted in its last cell', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<PinInput label="Code" length={4} onComplete={onComplete} />);
    await user.click(screen.getAllByRole('textbox')[0] ?? document.body);
    await user.keyboard('1234');
    await user.paste('56 78');
    expect(onComplete.mock.calls).toEqual([['1234'], ['5678']]);
    // A shorter paste still writes from its cell on.
    await user.paste('90');
    expect(screen.getAllByRole<HTMLInputElement>('textbox').map(({ value }) => value)).toEqual([
      '5',
      '6',
      '7',
      '9',
    ]);
  });

  it('UIC-PIN-INPUT-2.5 commits every full code and completes only a finished one', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onCommit = vi.fn();
    const onChange = vi.fn();
    render(
      <>
        <PinInput
          label="Code"
          length={4}
          onComplete={onComplete}
          onCommit={onCommit}
          onChange={onChange}
        />
        <button type="button">After</button>
      </>,
    );
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('123');
    expect(onCommit).not.toHaveBeenCalled();
    await user.keyboard('4');
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('1234');
    expect(onCommit).toHaveBeenLastCalledWith('1234');
    await user.keyboard('4');
    await user.paste('4');
    expect(onCommit).toHaveBeenCalledTimes(1);
    // Overwriting a cell of a full code commits the new code without completing it.
    await user.keyboard('5');
    expect(onChange).toHaveBeenLastCalledWith('1235');
    expect(onCommit).toHaveBeenLastCalledWith('1235');
    expect(onComplete).toHaveBeenCalledTimes(1);
    await user.click(htmlElement(cells()[1]));
    await user.paste('7');
    expect(values()).toEqual(['1', '7', '3', '5']);
    expect(onCommit).toHaveBeenLastCalledWith('1735');
    expect(onComplete).toHaveBeenCalledTimes(1);
    // A whole code at once completes, even over a full code.
    await user.click(htmlElement(cells()[0]));
    await user.paste('9876');
    expect(onComplete).toHaveBeenLastCalledWith('9876');
    expect(onComplete).toHaveBeenCalledTimes(2);
    // Filling the last empty cell again finishes the code.
    await user.keyboard('{End}{Backspace}');
    await user.keyboard('{End}1');
    expect(onComplete).toHaveBeenLastCalledWith('9871');
    expect(onComplete).toHaveBeenCalledTimes(3);
    await user.keyboard('{Backspace}{Backspace}');
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(onCommit).toHaveBeenLastCalledWith('98');
    expect(onComplete).toHaveBeenCalledTimes(3);
  });

  it('UIC-PIN-INPUT-2.5 completes a full code on Enter and keeps the form submit', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onCommit = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());
    render(
      <Form aria-label="Verify" onSubmit={onSubmit}>
        <PinInput
          label="Code"
          name="code"
          length={4}
          defaultValue="12"
          onComplete={onComplete}
          onCommit={onCommit}
        />
        <button type="submit">Verify</button>
      </Form>,
    );
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('{Enter}');
    expect(onComplete).not.toHaveBeenCalled();
    await user.keyboard('{End}34');
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('1234');
    onSubmit.mockClear();
    await user.click(htmlElement(cells()[1]));
    await user.keyboard('{Enter}');
    expect(onComplete).toHaveBeenCalledTimes(2);
    expect(onComplete).toHaveBeenLastCalledWith('1234');
    expect(onCommit).toHaveBeenLastCalledWith('1234');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('UIC-PIN-INPUT-2.5 distinguishes typing over a filled single cell from pasting a whole code', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onCommit = vi.fn();
    render(<PinInput label="Code" length={1} onComplete={onComplete} onCommit={onCommit} />);
    const input = screen.getByRole('textbox', { name: 'Character 1 of 1' });

    await user.type(input, '2');
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('2');
    await user.keyboard('3');
    expect(input).toHaveValue('3');
    expect(onCommit).toHaveBeenLastCalledWith('3');
    expect(onComplete).toHaveBeenCalledTimes(1);
    await user.keyboard('{Control>}a{/Control}4');
    expect(input).toHaveValue('4');
    expect(onCommit).toHaveBeenLastCalledWith('4');
    expect(onComplete).toHaveBeenCalledTimes(1);
    await user.paste('5');
    expect(input).toHaveValue('5');
    expect(onComplete.mock.calls).toEqual([['2'], ['5']]);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('6');
    expect(input).toHaveValue('6');
    expect(onComplete.mock.calls).toEqual([['2'], ['5'], ['6']]);
    // eslint-disable-next-line testing-library/prefer-user-event -- autofill replaces the input's value in one change event
    fireEvent.change(input, { target: { value: '7' } });
    expect(input).toHaveValue('7');
    expect(onComplete.mock.calls).toEqual([['2'], ['5'], ['6'], ['7']]);
  });

  it('UIC-PIN-INPUT-2.5 commits and completes with the code a caller changes', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onCommit = vi.fn();
    function Upper() {
      const [value, setValue] = useState('');
      return (
        <PinInput
          label="Code"
          length={2}
          type="alphanumeric"
          value={value}
          onChange={(next) => setValue(next.toUpperCase())}
          onComplete={onComplete}
          onCommit={onCommit}
        />
      );
    }
    const { container } = render(<Upper />);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('ab');
    expect(values()).toEqual(['A', 'B']);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('AB');
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('AB');
    expect(fieldOf(container)).not.toHaveAttribute('data-dirty');
  });

  it('UIC-PIN-INPUT-2.5 completes from the code the caller renders, once per edit', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onCommit = vi.fn();
    function Owned({ accept }: { accept: (next: string) => string | null }) {
      const [value, setValue] = useState('');
      return (
        <>
          <PinInput
            label="Code"
            length={4}
            value={value}
            onChange={(next) => {
              const accepted = accept(next);
              if (accepted !== null) setValue(accepted);
            }}
            onComplete={onComplete}
            onCommit={onCommit}
          />
          <button type="button" onClick={() => setValue('9876')}>
            Fill
          </button>
        </>
      );
    }
    const { rerender } = render(<Owned key="cut" accept={(next) => next.slice(0, 3)} />);
    await user.click(htmlElement(cells()[0]));
    await user.paste('1234');
    expect(values()).toEqual(['1', '2', '3', '']);
    expect(focusedIndex()).toBe(3);
    expect(onCommit).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
    // A value the caller sets itself is not an edit: it neither completes nor commits.
    await user.click(screen.getByRole('button', { name: 'Fill' }));
    expect(values()).toEqual(['9', '8', '7', '6']);
    expect(onComplete).not.toHaveBeenCalled();
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('123');

    rerender(<Owned key="ignore" accept={() => null} />);
    await user.click(htmlElement(cells()[0]));
    await user.paste('1234');
    expect(values()).toEqual(['', '', '', '']);
    expect(focusedIndex()).toBe(0);
    rerender(<Owned key="drop" accept={(next) => next.replaceAll(/[0-9]/g, '')} />);
    await user.click(htmlElement(cells()[0]));
    await user.paste('1234');
    expect(values()).toEqual(['', '', '', '']);
    expect(onComplete).not.toHaveBeenCalled();

    rerender(<Owned key="pad" accept={(next) => next.padEnd(4, '0')} />);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('5');
    expect(values()).toEqual(['5', '0', '0', '0']);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('5000');
    expect(onCommit).toHaveBeenLastCalledWith('5000');
    expect(onCommit).toHaveBeenCalledTimes(2);
  });

  it('UIC-PIN-INPUT-2.5 UIC-FIELD-1.11 keeps an edited code until focus leaves the field', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <>
        <PinInput showRestoreButton label="Code" length={4} onCommit={onCommit} />
        <button type="button">After</button>
      </>,
    );
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('12');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Restore Code' })).toHaveFocus();
    expect(onCommit).not.toHaveBeenCalled();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('12');
  });

  it('UIC-PIN-INPUT-2.9 selects every cell with Ctrl+A and empties them with Backspace or Delete', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PinInput label="Code" length={4} defaultValue="1234" onChange={onChange} />);
    await user.click(htmlElement(cells()[2]));
    await user.keyboard('{Control>}a{/Control}');
    for (const cell of cells()) expect(cell).toHaveAttribute('data-selected', 'true');
    await user.keyboard('{Backspace}');
    expect(values()).toEqual(['', '', '', '']);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('');
    expect(focusedIndex()).toBe(0);
    expect(cells()[0]).not.toHaveAttribute('data-selected');

    await user.keyboard('5678{Meta>}a{/Meta}{Delete}');
    expect(values()).toEqual(['', '', '', '']);
    expect(focusedIndex()).toBe(0);
  });

  it('UIC-PIN-INPUT-2.9 selects and cuts the code on a layout without Latin letters', async () => {
    const user = userEvent.setup({
      keyboardMap: [
        { code: 'ControlLeft', key: 'Control' },
        { code: 'KeyA', key: 'ф' },
        { code: 'KeyC', key: 'с' },
        { code: 'Delete', key: 'Delete' },
      ],
    });
    render(<PinInput label="Code" length={4} defaultValue="1234" />);
    await user.click(htmlElement(cells()[2]));
    await user.keyboard('{Control>}[KeyA][KeyC]{/Control}');
    // The copy chord keeps the selection, as it does on a Latin layout.
    for (const cell of cells()) expect(cell).toHaveAttribute('data-selected', 'true');
    await user.keyboard('{Delete}');
    expect(values()).toEqual(['', '', '', '']);
  });

  it('UIC-PIN-INPUT-2.9 copies, cuts, types over and pastes over the whole selected code', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PinInput label="Code" length={4} defaultValue="1234" onChange={onChange} />);
    await user.click(htmlElement(cells()[2]));
    await user.keyboard('{Control>}a{/Control}');
    const copied = await user.copy();
    expect(copied?.getData('text/plain')).toBe('1234');
    expect(cells()[0]).toHaveAttribute('data-selected', 'true');
    // A typed character replaces the code from the first cell, in one edit, also after Caps Lock.
    await user.keyboard('{CapsLock}9');
    expect(values()).toEqual(['9', '', '', '']);
    expect(onChange).toHaveBeenLastCalledWith('9');
    expect(focusedIndex()).toBe(1);
    await user.keyboard('876{Control>}a{/Control}');
    await user.paste('42');
    expect(values()).toEqual(['4', '2', '', '']);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('{Control>}a{/Control}');
    expect(cells()[0]).toHaveAttribute('data-selected', 'true');
    const cut = await user.cut();
    expect(cut?.getData('text/plain')).toBe('42');
    expect(values()).toEqual(['', '', '', '']);
    expect(focusedIndex()).toBe(0);
  });

  it('UIC-PIN-INPUT-2.9 ends the whole selection on another key, a press or a locked field', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PinInput label="Code" length={4} defaultValue="1234" />);
    await user.click(htmlElement(cells()[3]));
    await user.keyboard('{Control>}a{/Control}{ArrowLeft}');
    expect(cells()[0]).not.toHaveAttribute('data-selected');
    expect(focusedIndex()).toBe(2);
    await user.keyboard('{Control>}a{/Control}');
    await user.click(htmlElement(cells()[1]));
    expect(cells()[0]).not.toHaveAttribute('data-selected');
    await user.keyboard('{Backspace}');
    expect(values()).toEqual(['1', '3', '4', '']);

    rerender(<PinInput isReadOnly label="Code" length={4} defaultValue="1234" />);
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('{Control>}a{/Control}{Delete}');
    expect(values()).toEqual(['1', '3', '4', '']);
  });

  it('UIC-PIN-INPUT-2.6 reports a partly filled code', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <PinInput
        label="Code"
        length={4}
        validate={(value) =>
          value === '0000' ? { severity: 'error', message: 'Try another code.' } : null
        }
      />,
    );
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'valid');
    await user.click(htmlElement(cells()[0]));
    await user.keyboard('00');
    expect(message(container)).toBe('Use at least 4 characters.');
    await user.keyboard('00');
    expect(message(container)).toBe('Try another code.');
    await user.keyboard('{Backspace}{ArrowRight}5');
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'valid');
  });

  it('UIC-PIN-INPUT-2.6 reports a supplied code of the wrong length or characters and blocks its form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());
    function Verify(props: Omit<PinInputProps, 'label'>) {
      return (
        <Form aria-label="Verify" onSubmit={onSubmit}>
          <PinInput label="Code" name="code" validationMode="immediate" {...props} />
          <button type="submit">Verify</button>
        </Form>
      );
    }
    const { container, rerender } = render(<Verify length={4} value="12x456" />);
    expect(values()).toEqual(['1', '2', 'x', '4']);
    expect(message(container)).toBe('Enter a value in the expected format.');
    expect(fieldOf(container)).not.toHaveAttribute('data-complete');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(<Verify length={4} value="1234" />);
    expect(fieldOf(container)).toHaveAttribute('data-complete', 'true');
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'valid');
    rerender(<Verify length={2} value="1234" />);
    expect(values()).toEqual(['1', '2']);
    expect(message(container)).toBe('Use 2 characters or fewer.');
    expect(fieldOf(container)).not.toHaveAttribute('data-complete');
    rerender(<Verify length={6} value="1234" />);
    expect(message(container)).toBe('Use at least 6 characters.');
    rerender(<Verify length={4} type="alphabetic" value="1234" />);
    expect(message(container)).toBe('Enter a value in the expected format.');
    rerender(<Verify length={4} type="alphabetic" value="abcd" />);
    expect(fieldOf(container)).toHaveAttribute('data-complete', 'true');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(<Verify length={4} value="" />);
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'valid');
    rerender(<Verify length={4} value="" isRequired />);
    expect(message(container)).toBe('A value is required.');
  });

  it('UIC-PIN-INPUT-2.7 shows dirty state, restores, undoes and clears from the menu', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FieldMenus>
        <SavedCode showRestoreButton />
      </FieldMenus>,
    );
    await user.click(htmlElement(cells()[3]));
    await user.keyboard('9');
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('1239');
    await user.keyboard('{Backspace}');
    expect(fieldOf(container)).toHaveAttribute('data-dirty', 'true');
    await user.click(screen.getByRole('button', { name: 'Restore Code' }));
    expect(values()).toEqual(['1', '2', '3', '9']);
    expect(focusedIndex()).toBe(0);
    await user.keyboard('{Control>}z{/Control}');
    expect(values()).toEqual(['1', '2', '3', '']);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(values()).toEqual(['1', '2', '3', '9']);
    await chooseFieldMenuItem(user, htmlElement(cells()[0]), 'Clear');
    expect(values()).toEqual(['', '', '', '']);
  });

  it.each([
    ['a transition', false, (apply: () => void) => startTransition(apply)],
    ['a microtask', false, (apply: () => void) => queueMicrotask(() => act(apply))],
    [
      'a microtask after another render',
      true,
      (apply: () => void) => queueMicrotask(() => act(apply)),
    ],
  ])(
    'UIC-PIN-INPUT-2.1 UIC-PIN-INPUT-2.5 moves on and completes when the caller applies changes in %s',
    async (_name, rendersFirst, later) => {
      const user = userEvent.setup();
      const onComplete = vi.fn();
      const onCommit = vi.fn();
      function LateCode() {
        const [value, setValue] = useState('');
        const [, setEdits] = useState(0);
        return (
          <PinInput
            label="Code"
            length={4}
            value={value}
            onChange={(next) => {
              later(() => setValue(next));
              if (rendersFirst) setEdits((count) => count + 1);
            }}
            onComplete={onComplete}
            onCommit={onCommit}
          />
        );
      }
      render(<LateCode />);
      await user.click(htmlElement(cells()[0]));
      await user.keyboard('1234');
      expect(values()).toEqual(['1', '2', '3', '4']);
      expect(focusedIndex()).toBe(3);
      expect(onComplete).toHaveBeenCalledExactlyOnceWith('1234');
      expect(onCommit).toHaveBeenCalledExactlyOnceWith('1234');
    },
  );

  it('UIC-PIN-INPUT-2.5 completes no code the caller sets after refusing an edit', () => {
    const onComplete = vi.fn();
    const onCommit = vi.fn();
    const code = (value: string) => (
      <PinInput label="Code" length={4} value={value} onComplete={onComplete} onCommit={onCommit} />
    );
    const { rerender } = render(code('123'));
    const last = htmlElement(cells()[3]);
    act(() => last.focus());
    // eslint-disable-next-line testing-library/prefer-user-event -- the edit must be the only event before the caller's own value.
    fireEvent.change(last, { target: { value: '4' } });
    expect(values()).toEqual(['1', '2', '3', '']);
    rerender(code('9876'));
    expect(values()).toEqual(['9', '8', '7', '6']);
    expect(onComplete).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('UIC-PIN-INPUT-2.1 leaves focus alone when a refused digit is set after focus left the cells', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    function Refusing() {
      const [value, setValue] = useState('123');
      return (
        <>
          <PinInput label="Code" length={4} value={value} onComplete={onComplete} />
          <button type="button" onClick={() => setValue('9876')}>
            Fill
          </button>
        </>
      );
    }
    render(<Refusing />);
    await user.click(htmlElement(cells()[3]));
    await user.keyboard('4');
    const fill = screen.getByRole('button', { name: 'Fill' });
    await user.click(fill);
    expect(values()).toEqual(['9', '8', '7', '6']);
    expect(fill).toHaveFocus();
    expect(onComplete).not.toHaveBeenCalled();
  });
});
