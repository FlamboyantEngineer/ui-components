import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { elementOf, fieldOf } from '../../../test/elements.js';
import { chooseFieldMenuItem } from '../../../test/field-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { recordResizes } from '../../../test/observers.js';
import { expectRootProps } from '../../../test/root-props.js';
import { FieldMenus } from '../field/menus/index.js';
import { TextField, type TextFieldProps } from './text-field.js';

/** A field whose committed value is the caller's, as when a form saves it. */
function SavedField(props: Omit<TextFieldProps, 'label'>) {
  const [saved, setSaved] = useState('Apple');
  return (
    <>
      <TextField label="Fruit" committedValue={saved} onCommit={setSaved} {...props} />
      <output>{saved}</output>
    </>
  );
}

/** A field whose host rewrites each change before it takes it. */
function FilteredField(props: {
  filter: (text: string) => string;
  onCommit: (value: string) => void;
}) {
  const [value, setValue] = useState('');
  return (
    <TextField
      label="Code"
      value={value}
      onChange={(next) => setValue(props.filter(next))}
      onCommit={props.onCommit}
    />
  );
}

const growingNotes = (value: string) => (
  <TextField label="Notes" multiline minRows={1} value={value} onChange={() => {}} />
);

describe('TextField', () => {
  it.each([
    ['a digits filter', '12x', '12', (text: string) => text.replaceAll(/\D/g, '')],
    ['a length cap', '1234', '123', (text: string) => text.slice(0, 3)],
    ['a trim', 'ab ', 'ab', (text: string) => text.trim()],
  ])('UIC-FIELD-2.2 saves the text left after %s', async (_name, typed, saved, filter) => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { unmount } = render(<FilteredField filter={filter} onCommit={onCommit} />);
    await user.type(screen.getByRole('textbox', { name: 'Code' }), typed);
    await user.tab();
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(saved);
    unmount();

    onCommit.mockClear();
    render(<FilteredField filter={filter} onCommit={onCommit} />);
    await user.type(screen.getByRole('textbox', { name: 'Code' }), `${typed}{Enter}`);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(saved);
  });

  it('UIC-FIELD-2.2 saves the text a host shows only after the reader has left', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    function LateField() {
      const [value, setValue] = useState('a');
      return (
        <TextField
          label="Code"
          value={value}
          onChange={(next) => setTimeout(() => act(() => setValue(next)), 30)}
          onCommit={onCommit}
        />
      );
    }
    render(<LateField />);
    const input = screen.getByRole('textbox', { name: 'Code' });
    await user.type(input, 'b');
    await user.tab();
    await waitFor(() => expect(onCommit).toHaveBeenCalledExactlyOnceWith('ab'));
    expect(input).toHaveValue('ab');
  });

  it('UIC-COMPOSITION-5.1 keeps the last controlled text when the host stops controlling it', async () => {
    const user = userEvent.setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { rerender } = render(<TextField label="Query" value="q" onChange={() => undefined} />);
    rerender(<TextField label="Query" value={undefined} onChange={() => undefined} />);
    const input = screen.getByRole('textbox', { name: 'Query' });
    expect(input).toHaveValue('q');
    await user.type(input, 'r');
    expect(input).toHaveValue('qr');
    warn.mockRestore();
  });

  it('UIC-TEXT-FIELD-1.1 is a field around a text field that starts empty', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<TextField label="Fruit" onChange={onChange} />);
    expect(fieldOf(container)).toHaveClass('ui-field', 'ui-text-field');
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    expect(input).toHaveValue('');
    await user.type(input, 'Fig');
    expect(onChange).toHaveBeenLastCalledWith('Fig');
    expect(input).toHaveValue('Fig');
    expectHooksMatchSpec(container, 'TEXT-FIELD', { slots: ['box', 'input'] });
    expectHooksMatchSpec(container, 'FIELD', { slots: ['label', 'control', 'message'] });
  });

  it('UIC-TEXT-FIELD-1.2 UIC-FIELD-8.3 edits several lines in a text area and passes its input props on', async () => {
    const user = userEvent.setup();
    const events: string[] = [];
    const { container, unmount } = render(
      <TextField
        label="Notes"
        multiline
        placeholder="Write a note"
        onFocus={() => events.push('focus')}
      />,
    );
    const area = screen.getByRole('textbox', { name: 'Notes' });
    expect(area.tagName).toBe('TEXTAREA');
    expect(area).toHaveClass('ui-text-field__input');
    expect(area).toHaveAttribute('placeholder', 'Write a note');
    expect(fieldOf(container)).toHaveAttribute('data-multiline', 'true');
    await user.click(area);
    expect(events).toEqual(['focus']);
    expectHooksMatchSpec(container, 'TEXT-FIELD', { slots: ['box', 'input'] });
    unmount();

    const { container: single } = render(
      <TextField
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        spellCheck={false}
        autoFocus
        onKeyDown={(event) => events.push(`key:${event.key}`)}
      />,
    );
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('name', 'email');
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).toHaveAttribute('inputmode', 'email');
    expect(input).toHaveAttribute('spellcheck', 'false');
    expect(input).toHaveFocus();
    expect(fieldOf(single)).not.toHaveAttribute('data-multiline');
    await user.keyboard('a');
    expect(events).toContain('key:a');
  });

  it('UIC-TEXT-FIELD-1.3 names, describes and locks the control', () => {
    const { rerender } = render(
      <TextField id="fruit" label="Fruit" description="Pick a fruit." isRequired />,
    );
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-errormessage', 'fruit-message');
    expect(input).toHaveAccessibleDescription('Pick a fruit. A value is required.');
    rerender(<TextField id="fruit" label="Fruit" defaultValue="Fig" isReadOnly />);
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-invalid');
    rerender(<TextField id="fruit" label="Fruit" defaultValue="Fig" isDisabled />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  it('UIC-TEXT-FIELD-1.4 forwards the class name, data attributes and id to its root', () => {
    const root = expectRootProps(
      (props) => <TextField {...props} label="Fruit" />,
      'ui-text-field',
      'TEXT-FIELD',
    );
    expect(root).toHaveClass('ui-field');
    expect(screen.getByRole('textbox')).toHaveAttribute('id', 'caller-id-control');
  });

  it('UIC-TEXT-FIELD-2.1 commits on blur and Enter, once per value', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<TextField showRestoreButton label="Fruit" defaultValue="Fig" onCommit={onCommit} />);
    const input = screen.getByRole('textbox');
    await user.type(input, 's');
    await user.keyboard('{Enter}{Enter}');
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenLastCalledWith('Figs');
    await user.tab();
    expect(onCommit).toHaveBeenCalledTimes(1);
    await user.type(input, '!');
    // Tab reaches the restore button inside the field; leaving the field commits.
    await user.tab();
    expect(screen.getByRole('button', { name: 'Restore Fruit' })).toHaveFocus();
    expect(onCommit).toHaveBeenCalledTimes(1);
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith('Figs!');
    await user.clear(input);
    await user.type(input, 'Kiwi');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set a key code on a keydown
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(onCommit).toHaveBeenCalledTimes(2);
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('Kiwi');
  });

  it('UIC-TEXT-FIELD-2.1 keeps Enter as a line break in a multiline field and commits on blur', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<TextField label="Notes" multiline onCommit={onCommit} />);
    await user.type(screen.getByRole('textbox'), 'One{Enter}Two');
    expect(onCommit).not.toHaveBeenCalled();
    await user.tab();
    await user.tab();
    expect(onCommit).toHaveBeenCalledWith('One\nTwo');
  });

  it('UIC-FIELD-2.2 UIC-TEXT-FIELD-2.2 keeps a value that loads later through Escape and leaving', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const field = (value: string) => (
      <TextField label="Name" value={value} onChange={onChange} onCommit={onCommit} />
    );
    const { rerender } = render(field(''));
    rerender(field('Loaded'));
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input.closest('.ui-field')).not.toHaveAttribute('data-dirty');
    await user.tab();
    expect(input).toHaveFocus();
    await user.keyboard('{Escape}');
    await user.tab();
    expect(onChange).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('UIC-FIELD-2.2 saves the text a host tidies in an effect after it took it', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    function TidyingField() {
      const [value, setValue] = useState('');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the host under test tidies its value this way
      useEffect(() => setValue(value.toUpperCase()), [value]);
      return <TextField label="Name" value={value} onChange={setValue} onCommit={onCommit} />;
    }
    render(<TidyingField />);
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, 'ab');
    expect(input).toHaveValue('AB');
    expect(input.closest('.ui-field')).toHaveAttribute('data-dirty', 'true');
    await user.tab();
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('AB');
  });

  it('UIC-TEXT-FIELD-2.2 reverts an edit on Escape without letting the key out', async () => {
    const user = userEvent.setup();
    const outer = vi.fn<(key: string) => void>();
    render(
      <div onKeyDown={(event) => outer(event.key)}>
        <TextField label="Fruit" defaultValue="Fig" />
      </div>,
    );
    const input = screen.getByRole('textbox');
    await user.type(input, 's');
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('Fig');
    expect(input).toHaveFocus();
    expect(outer).not.toHaveBeenCalledWith('Escape');
    await user.keyboard('{Escape}');
    expect(outer).toHaveBeenCalledWith('Escape');
  });

  it('UIC-TEXT-FIELD-2.3 checks length and format without blocking typing', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TextField
        label="Code"
        minLength={2}
        maxLength={4}
        pattern={/[A-Z]+/}
        trim
        validate={() => ({ severity: 'warning', message: 'Check the code.' })}
      />,
    );
    const input = screen.getByRole('textbox');
    const message = () => container.querySelector('.ui-field__message')?.textContent;
    await user.type(input, 'A');
    expect(message()).toBe('Use at least 2 characters.');
    await user.type(input, 'BCDE');
    expect(input).toHaveValue('ABCDE');
    expect(message()).toBe('Use 4 characters or fewer.');
    await user.clear(input);
    await user.type(input, ' ab ');
    expect(message()).toBe('Enter a value in the expected format.');
    await user.clear(input);
    await user.type(input, ' AB ');
    expect(message()).toBe('Check the code.');
  });

  it('UIC-TEXT-FIELD-2.4 shows warnings and pending checks', () => {
    const { container, rerender } = render(
      <TextField
        label="Fruit"
        defaultValue="Lime"
        validate={(value) =>
          value === 'Lime' ? { severity: 'warning', message: 'Limes are sour.' } : null
        }
      />,
    );
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'warning');
    expect(screen.getByText('Limes are sour.')).toBeInTheDocument();
    rerender(<TextField label="Fruit" defaultValue="Lime" isPending />);
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'pending');
    expect(screen.getByText('Validating')).toBeInTheDocument();
  });

  it('UIC-TEXT-FIELD-2.4 shows dirty state, restores, undoes and redoes', async () => {
    const user = userEvent.setup();
    const { container } = render(<SavedField showRestoreButton />);
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    await user.type(input, 's');
    await user.tab();
    await user.tab();
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('Apples');
    expect(fieldOf(container)).not.toHaveAttribute('data-dirty');
    await user.click(input);
    await user.type(input, '!');
    expect(fieldOf(container)).toHaveAttribute('data-dirty', 'true');
    await user.click(screen.getByRole('button', { name: 'Restore Fruit' }));
    expect(input).toHaveValue('Apples');
    expect(input).toHaveFocus();
    await user.keyboard('{Control>}z{/Control}');
    expect(input).toHaveValue('Apples!');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(input).toHaveValue('Apples');
  });

  it('UIC-TEXT-FIELD-2.4 clears and sets the default from the field menu', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <FieldMenus menu={['clear', 'set-default']}>
        <TextField label="Fruit" defaultValue="Apple" committedValue="Pear" onCommit={onCommit} />
      </FieldMenus>,
    );
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    await chooseFieldMenuItem(user, input, 'Clear');
    expect(input).toHaveValue('');
    expect(onCommit).toHaveBeenLastCalledWith('');
    await chooseFieldMenuItem(user, input, 'Set to default');
    expect(input).toHaveValue('Apple');
    expect(onCommit).toHaveBeenLastCalledWith('Apple');
  });

  it('UIC-TEXT-FIELD-2.4 keeps the draft while its menu is open, so Reset puts the committed value back', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <FieldMenus>
        <TextField label="Fruit" defaultValue="Fig" onCommit={onCommit} />
      </FieldMenus>,
    );
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    await user.type(input, 's');
    await chooseFieldMenuItem(user, input, 'Reset');
    expect(onCommit).not.toHaveBeenCalled();
    expect(input).toHaveValue('Fig');
    await waitFor(() => expect(input).toHaveFocus());
  });

  it('UIC-TEXT-FIELD-3.1 draws zero adornments and skips empty ones', () => {
    const { container, rerender } = render(
      <TextField label="Count" startAdornment={0} endAdornment={0} />,
    );
    expect(container.querySelector('.ui-text-field__start')).toHaveTextContent('0');
    expect(container.querySelector('.ui-text-field__end')).toHaveTextContent('0');
    rerender(<TextField label="Count" startAdornment={false} endAdornment={null} />);
    expect(container.querySelector('.ui-text-field__group')).not.toHaveAttribute('data-framed');
  });

  it('UIC-TEXT-FIELD-3.1 frames adornments with the input', () => {
    const { container, rerender } = render(
      <TextField
        label="Price"
        startAdornment="€"
        endAdornment={<button type="button">Convert</button>}
      />,
    );
    const group = container.querySelector('.ui-text-field__group');
    expect(group).toHaveAttribute('role', 'presentation');
    expect(group).toHaveAttribute('data-framed', 'true');
    expect([...(group?.children ?? [])].map((node) => node.className.split(' ')[0])).toEqual([
      'ui-text-field__start',
      'ui-text-field__input',
      'ui-text-field__end',
    ]);
    expect(container.querySelector('.ui-text-field__start')).toHaveTextContent('€');
    expect(screen.getByRole('button', { name: 'Convert' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Price' })).toBeInTheDocument();
    expectHooksMatchSpec(container, 'TEXT-FIELD', { slots: ['box', 'group', 'start', 'end'] });
    rerender(<TextField label="Price" />);
    expect(container.querySelector('.ui-text-field__group')).not.toHaveAttribute('data-framed');
  });

  it('UIC-TEXT-FIELD-3.1 UIC-FIELD-4.1 holds the restore button in a framed group, before the end adornment', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TextField label="Weight" endAdornment="kg" committedValue="12" showRestoreButton />,
    );
    await user.type(screen.getByRole('textbox', { name: 'Weight' }), '5');
    const group = container.querySelector('.ui-text-field__group');
    const restore = screen.getByRole('button', { name: 'Restore Weight' });
    expect(restore.parentElement).toBe(group);
    expect(restore.previousElementSibling).toHaveClass('ui-text-field__input');
    expect(restore.nextElementSibling).toHaveClass('ui-text-field__end');
    expect(container.querySelectorAll('.ui-field-restore-button')).toHaveLength(1);
    await user.click(restore);
    expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveValue('12');
  });

  it('UIC-TEXT-FIELD-3.1 keeps the input, its selection and its ref as adornments come and go', async () => {
    const user = userEvent.setup();
    const ref = vi.fn();
    const { rerender } = render(<TextField label="Code" defaultValue="abcdef" inputRef={ref} />);
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Code' });
    await user.click(input);
    input.setSelectionRange(2, 4);
    const steps = [
      { endAdornment: 'kg' },
      { startAdornment: '#', endAdornment: 'kg' },
      { startAdornment: '#' },
      {},
    ];
    for (const adornments of steps) {
      rerender(<TextField label="Code" defaultValue="abcdef" inputRef={ref} {...adornments} />);
      expect(screen.getByRole('textbox', { name: 'Code' })).toBe(input);
      expect(input).toHaveFocus();
      expect([input.selectionStart, input.selectionEnd]).toEqual([2, 4]);
    }
    expect(ref).toHaveBeenCalledTimes(1);
  });

  it('UIC-TEXT-FIELD-3.2 reveals a masked value from a toggle button', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <TextField label="Password" type="password" allowsReveal defaultValue="s3cret" />,
    );
    const input = elementOf(container.querySelector('input'), 'HTMLInputElement');
    const reveal = screen.getByRole('button', { name: 'Show Password' });
    expect(input).toHaveAttribute('type', 'password');
    expect(reveal).toHaveAttribute('aria-pressed', 'false');
    expect(reveal).toHaveClass('ui-text-field__reveal', 'ui-button');
    expect(reveal.querySelector('[data-glyph="eye"]')).not.toBeNull();
    await user.click(input);
    await user.click(reveal);
    expect(input).toHaveAttribute('type', 'text');
    expect(reveal).toHaveAttribute('aria-pressed', 'true');
    expect(reveal.querySelector('[data-glyph="eye-slash"]')).not.toBeNull();
    expect(input).toHaveFocus();
    await user.tab();
    expect(reveal).toHaveFocus();
    await user.keyboard(' ');
    expect(input).toHaveAttribute('type', 'password');
    expectHooksMatchSpec(container, 'TEXT-FIELD', { slots: ['group', 'reveal'] });
    rerender(<TextField label="Password" type="password" allowsReveal isDisabled />);
    expect(screen.getByRole('button', { name: 'Show Password' })).toBeDisabled();
    rerender(<TextField label="Password" type="password" />);
    expect(screen.queryByRole('button', { name: 'Show Password' })).not.toBeInTheDocument();
    rerender(<TextField label="Password" allowsReveal />);
    expect(screen.queryByRole('button', { name: 'Show Password' })).not.toBeInTheDocument();
  });

  it('UIC-TEXT-FIELD-3.3 grows a text area with its text between its row limits', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <TextField label="Notes" multiline minRows={2} maxRows={4} />,
    );
    const area = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' });
    expect(area).toHaveAttribute('rows', '2');
    expect(fieldOf(container)).toHaveAttribute('data-autosize', 'true');
    area.style.lineHeight = '20px';
    area.style.padding = '0px';
    Object.defineProperty(area, 'scrollHeight', {
      configurable: true,
      get: () => area.value.split('\n').length * 20,
    });
    await user.type(area, 'One');
    expect(area.style.height).toBe('2lh');
    await user.type(area, '{Enter}Two{Enter}Three');
    expect(area.style.height).toBe('3lh');
    await user.type(area, '{Enter}Four{Enter}Five{Enter}Six');
    expect(area.style.height).toBe('4lh');
    expectHooksMatchSpec(container, 'TEXT-FIELD');
    rerender(<TextField label="Notes" multiline />);
    expect(fieldOf(container)).not.toHaveAttribute('data-autosize');
    expect(area.style.height).toBe('');
    await user.type(area, '{Enter}Seven');
    expect(area.style.height).toBe('');
    rerender(<TextField label="Notes" multiline maxRows={2} />);
    expect(area.style.height).toBe('2lh');
    rerender(<TextField label="Notes" multiline />);
    expect(area.style.height).toBe('');
  });

  it('UIC-TEXT-FIELD-3.3 keeps the height of a hidden text area until it shows', () => {
    const { report } = recordResizes();
    const { rerender } = render(growingNotes('One'));
    const area = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' });
    area.style.lineHeight = '20px';
    area.style.padding = '0px';
    let isDrawn = true;
    Object.defineProperty(area, 'scrollHeight', {
      configurable: true,
      get: () => (isDrawn ? area.value.split('\n').length * 20 : 0),
    });
    act(() => report(area, { width: 300, height: 20 }));
    rerender(growingNotes('One\nTwo'));
    expect(area.style.height).toBe('2lh');
    isDrawn = false;
    act(() => report(area, { width: 0, height: 0 }));
    rerender(growingNotes('One\nTwo\nThree'));
    expect(area.style.height).toBe('2lh');
    isDrawn = true;
    act(() => report(area, { width: 300, height: 40 }));
    expect(area.style.height).toBe('3lh');
  });

  it('UIC-TEXT-FIELD-3.3 measures a growing text area again when fonts finish loading', () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    try {
      render(<TextField label="Notes" multiline minRows={1} defaultValue="One line of notes" />);
      const area = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' });
      area.style.lineHeight = '20px';
      area.style.padding = '0px';
      let lines = 1;
      Object.defineProperty(area, 'scrollHeight', { configurable: true, get: () => lines * 20 });
      lines = 2;
      act(() => {
        fonts.dispatchEvent(new Event('loadingdone'));
      });
      expect(area.style.height).toBe('2lh');
    } finally {
      delete (document as { fonts?: unknown }).fonts;
    }
  });

  it('UIC-TEXT-FIELD-3.4 counts trimmed text with trim, as the length rules do', () => {
    const { container } = render(
      <TextField label="Code" defaultValue="abc   " maxLength={4} trim showCount />,
    );
    const count = container.querySelector('.ui-text-field__count');
    expect(count).toHaveTextContent('3/4');
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'valid');
  });

  it('UIC-TEXT-FIELD-3.4 counts the text in the description, as the length rules count it', async () => {
    const user = userEvent.setup();
    const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
    const { container, rerender } = render(
      <TextField label="Status" description="Shown to everyone." maxLength={10} showCount />,
    );
    const input = screen.getByRole('textbox', { name: 'Status' });
    const count = container.querySelector('.ui-field__description .ui-text-field__count');
    expect(count).toHaveTextContent('0/10');
    await user.type(input, 'Away');
    expect(count).toHaveTextContent('4/10');
    expect(input).toHaveAccessibleDescription('Shown to everyone. 4/10');
    expectHooksMatchSpec(container, 'TEXT-FIELD', { slots: ['count'] });
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    rerender(
      <TextField
        label="Status"
        value={family}
        maxLength={1}
        showCount
        getLength={(text) => [...segmenter.segment(text)].length}
      />,
    );
    expect(container.querySelector('.ui-text-field__count')).toHaveTextContent('1/1');
    expect(fieldOf(container)).toHaveAttribute('data-validation', 'valid');
    rerender(<TextField label="Status" value="Away" showCount />);
    expect(container.querySelector('.ui-text-field__count')).toHaveTextContent('4');
  });
});
