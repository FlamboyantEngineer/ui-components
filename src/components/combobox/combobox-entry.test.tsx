import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { flattenPickerItems } from '../field/field.js';
import { Combobox, type ComboboxItem } from './combobox.js';
import { findCompletion, findFirstOptionKey, hasOptionLabelled } from './combobox-options.js';

const fruit: ComboboxItem[] = [
  { id: 'grape', label: 'Grape' },
  { id: 'apricot', label: 'Apricot', isDisabled: true },
  { id: 'apple', label: 'Apple' },
  { id: 'papaya', label: 'Papaya' },
  { id: 'citrus', label: 'Citrus', options: [{ id: 'lemon', label: 'Lemon' }] },
];

function input() {
  return screen.getByRole<HTMLInputElement>('combobox');
}

function highlighted() {
  const id = input().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent : null;
}

describe('Combobox entry', () => {
  it('UIC-COMBOBOX-3.3 keeps the first enabled match highlighted so Enter picks it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Combobox aria-label="Fruit" defaultItems={fruit} autoHighlight onChange={onChange} />);
    await user.type(input(), 'ap');
    await screen.findByRole('listbox');
    expect(highlighted()).toBe('Grape');
    await user.type(input(), 'r');
    // Apricot is disabled, so nothing matches "apr" but it; nothing is highlighted.
    expect(highlighted()).toBeNull();
    await user.type(input(), '{Backspace}p');
    expect(highlighted()).toBe('Apple');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('apple', { reason: 'select' });
    expect(input()).toHaveValue('Apple');
  });

  it('UIC-COMBOBOX-2.4 leaves the Enter that confirms a composed word to the input method', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { unmount } = render(
      <Combobox aria-label="Fruit" defaultItems={fruit} autoHighlight onChange={onChange} />,
    );
    await user.type(input(), 'app');
    await screen.findByRole('listbox');
    expect(highlighted()).toBe('Apple');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('apple', { reason: 'select' });
    unmount();

    render(<Combobox aria-label="Fruit" defaultItems={fruit} />);
    await user.type(input(), 'ap');
    await screen.findByRole('listbox');
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 });
    expect(input()).toHaveValue('ap');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('UIC-COMBOBOX-3.3 highlights nothing on its own without autoHighlight', async () => {
    const user = userEvent.setup();
    render(<Combobox aria-label="Fruit" defaultItems={fruit} />);
    await user.type(input(), 'ap');
    await screen.findByRole('listbox');
    expect(highlighted()).toBeNull();
  });

  it('UIC-COMBOBOX-3.4 completes typed text inline and selects the added part', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Combobox aria-label="Fruit" defaultItems={fruit} completesInline onChange={onChange} />,
    );
    expect(input()).toHaveAttribute('aria-autocomplete', 'both');
    await user.type(input(), 'ap');
    await screen.findByRole('listbox');
    expect(input()).toHaveValue('apple');
    expect(input().selectionStart).toBe(2);
    expect(input().selectionEnd).toBe(5);
    expect(highlighted()).toBe('Apple');
    // The list stays filtered by what was typed, not by the completion.
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Grape',
      'Apricot',
      'Apple',
      'Papaya',
    ]);
    await user.keyboard('{Backspace}');
    expect(input()).toHaveValue('ap');
    await user.keyboard('p');
    expect(input()).toHaveValue('apple');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('apple', { reason: 'select' });
    expect(input()).toHaveValue('Apple');
  });

  it('UIC-COMBOBOX-3.4 leaves an edit inside the text and its caret alone', async () => {
    const user = userEvent.setup();
    const items = [{ id: 'abcd', label: 'abcd' }];
    render(
      <Combobox
        aria-label="Letters"
        defaultItems={items}
        defaultInputValue="ac"
        completesInline
        autoHighlight
      />,
    );
    await user.click(input());
    await user.keyboard('{End}{ArrowLeft}b');
    expect(input()).toHaveValue('abc');
    expect(input().selectionStart).toBe(2);
    expect(input().selectionEnd).toBe(2);
    await user.keyboard('x');
    expect(input()).toHaveValue('abxc');
    expect(input().selectionStart).toBe(3);
    // Replacing a selection inside the text does not complete either.
    input().setSelectionRange(1, 3);
    await user.keyboard('b');
    expect(input()).toHaveValue('abc');
    expect(input().selectionStart).toBe(2);
    await user.keyboard('{Delete}');
    expect(input()).toHaveValue('ab');
    expect(highlighted()).toBe('abcd');
  });

  it('UIC-COMBOBOX-3.4 completes text typed or pasted at the end', async () => {
    const user = userEvent.setup();
    render(<Combobox aria-label="Fruit" defaultItems={fruit} completesInline />);
    await user.click(input());
    await user.paste('le');
    expect(input()).toHaveValue('lemon');
    expect(input().selectionStart).toBe(2);
    expect(input().selectionEnd).toBe(5);
    await user.keyboard('m');
    expect(input()).toHaveValue('lemon');
    expect(input().selectionStart).toBe(3);
  });

  it('UIC-COMBOBOX-3.4 finds completions and first options from the suggestions', () => {
    const options = flattenPickerItems(fruit);
    expect(findCompletion(options, 'Le')).toEqual({ typed: 'Le', text: 'Lemon', key: 'lemon' });
    expect(findCompletion(options, 'apr')).toBeNull();
    expect(findCompletion(options, 'apple')).toBeNull();
    expect(findCompletion(options, '')).toBeNull();
    // A label written with combining marks completes a composed prefix, keeping the typed text.
    const decomposed = [{ id: 'creme', label: 'Cre\u0300me fraîche' }];
    expect(findCompletion(decomposed, 'crè')).toEqual({
      typed: 'crè',
      text: 'crème fraîche',
      key: 'creme',
    });
    expect(hasOptionLabelled(decomposed, ' CRÈME FRAÎCHE ')).toBe(true);
    expect(hasOptionLabelled(decomposed, 'creme fraiche')).toBe(false);
    const collection = {
      *[Symbol.iterator]() {
        yield { key: 'citrus', type: 'section' };
        yield { key: 'grape', type: 'item' };
      },
      getChildren: () => [
        { key: 'header', type: 'header' },
        { key: 'lemon', type: 'item' },
      ],
    };
    expect(findFirstOptionKey(collection, () => false)).toBe('lemon');
    expect(findFirstOptionKey(collection, (key) => key === 'lemon')).toBe('grape');
    expect(findFirstOptionKey(collection, () => true)).toBeNull();
  });
});
