import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize, stubSizes } from '../../../test/element-size.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { PlusGlyph } from '../../core/glyphs.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { requireDefined } from '../../utils/require-defined.js';
import { SelectField, type SelectFieldOption } from './select-field.js';

const fruit: SelectFieldOption[] = [
  { id: 'apple', label: 'Apple', description: 'Crisp', icon: PlusGlyph },
  { id: 'pear', label: 'Pear' },
  { id: 'plum', label: 'Plum', isDisabled: true },
  { id: 'fig', label: 'Fig' },
];

const orchard: SelectFieldOption[] = [
  'Apricot',
  'Banana',
  'Cherry',
  'Damson',
  'Elderberry',
  'Feijoa',
  'Guava',
  'Huckleberry',
  'Jujube',
  'Kiwi',
  'Lime',
  'Mango',
].map((label) => ({ id: label.toLowerCase(), label }));
orchard[3] = { ...requireDefined(orchard[3]), description: 'A small plum' };

function trigger(name: RegExp | string = /Fruit$/) {
  return screen.getByRole('button', { name });
}

function optionNames() {
  return screen
    .getAllByRole('option')
    .map((option) => fromCollectionKey(option.getAttribute('data-key') ?? ''));
}

const items = (length: number): SelectFieldOption[] =>
  Array.from({ length }, (_, index) => ({ id: `item-${index}`, label: `Item ${index}` }));

/** jsdom lays nothing out: lists show 160 pixels of rows 32 high, as the reference sheet draws them. */
function stubListLayout() {
  stubElementSize(200, 160);
  stubSizes({ '*': { scrollHeight: 32, scrollWidth: 200 } });
}

describe('SelectField list', () => {
  it('UIC-SELECT-FIELD-3.1 opens the options in a dropdown-layer popover and closes on Escape', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <SelectField label="Fruit" options={fruit} defaultValue="pear" onOpenChange={onOpenChange} />,
    );
    await user.click(trigger('Pear Fruit'));
    const listbox = screen.getByRole('listbox');
    const popover = htmlElement(listbox.closest('.ui-select-field__popover'));
    expect(popover).toHaveAttribute('data-layer', 'dropdown');
    expect(popover.style.zIndex).not.toBe('');
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('option', { name: 'Pear' })).toHaveAttribute('data-focused', 'true');
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', {
      slots: ['popover', 'listbox', 'option'],
    });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    act(() => trigger('Pear Fruit').focus());
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-3.1 follows a controlled open state', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <SelectField label="Fruit" options={fruit} isOpen={false} onOpenChange={onOpenChange} />,
    );
    await user.click(trigger());
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    rerender(<SelectField label="Fruit" options={fruit} isOpen onOpenChange={onOpenChange} />);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-3.2 draws icon, label and description and refuses disabled options', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<SelectField label="Fruit" options={fruit} onCommit={onCommit} />);
    await user.click(trigger());
    const apple = screen.getByRole('option', { name: 'Apple Crisp' });
    expect(apple).not.toHaveAttribute('aria-labelledby');
    expect(apple.querySelector('.ui-select-field__option-icon')).toHaveClass('ui-icon');
    expect(apple.querySelector('.ui-select-field__option-label')).toHaveTextContent('Apple');
    expect(apple.querySelector('.ui-select-field__option-description')).toHaveTextContent('Crisp');
    const plum = screen.getByRole('option', { name: 'Plum' });
    expect(plum).toHaveAttribute('aria-disabled', 'true');
    await user.click(plum);
    expect(onCommit).not.toHaveBeenCalled();
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', {
      slots: ['option-icon', 'option-label', 'option-description'],
    });
  });

  it('UIC-SELECT-FIELD-3.3 checks the chosen option, then replaces it, closes and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<SelectField label="Fruit" options={fruit} defaultValue="apple" />);
    await user.click(trigger('Apple Fruit'));
    const listbox = screen.getByRole('listbox');
    const indicator = (name: string) =>
      within(listbox)
        .getByRole('option', { name })
        .querySelector('.ui-select-field__option-indicator');
    expect(indicator('Apple Crisp')).toBe(
      within(listbox).getByRole('option', { name: 'Apple Crisp' }).lastElementChild,
    );
    expect(indicator('Apple Crisp')).toHaveAttribute('aria-hidden', 'true');
    expect(indicator('Apple Crisp')).toHaveAttribute('data-slot', 'select-item-indicator');
    expect(indicator('Pear')).toBeNull();
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', { slots: ['option-indicator'] });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger('Pear Fruit')).toHaveFocus());
  });

  it('UIC-SELECT-FIELD-3.4 keeps a multiple list open and checks the chosen options', async () => {
    const user = userEvent.setup();
    render(
      <SelectField
        label="Fruit"
        selectionMode="multiple"
        options={fruit}
        defaultValue={['pear']}
      />,
    );
    await user.click(trigger());
    const listbox = screen.getByRole('listbox');
    expect(listbox).toHaveAttribute('aria-multiselectable', 'true');
    const check = (name: string) =>
      within(listbox).getByRole('option', { name }).querySelector('.ui-select-field__option-check');
    expect(check('Pear')).toHaveAttribute('aria-hidden', 'true');
    expect(check('Pear')?.querySelector('[data-glyph="check"]')).not.toBeNull();
    expect(check('Fig')?.querySelector('[data-glyph="check"]')).toBeNull();
    await user.click(within(listbox).getByRole('option', { name: 'Fig' }));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(within(listbox).getByRole('option', { name: 'Fig' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', { slots: ['option-check'] });
  });

  it('UIC-SELECT-FIELD-3.5 filters a long list by label and description from a search field', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<SelectField label="Fruit" options={orchard} onCommit={onCommit} />);
    await user.click(trigger());
    const search = screen.getByRole('searchbox', { name: 'Search' });
    expect(search).toHaveClass('ui-select-field__search-input');
    expect(search.closest('.ui-select-field__search')).not.toBeNull();
    await waitFor(() => expect(search).toHaveFocus());
    await user.keyboard('AN');
    expect(optionNames()).toEqual(['banana', 'mango']);
    await user.clear(search);
    await user.keyboard('plum');
    expect(optionNames()).toEqual(['damson']);
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', { slots: ['search', 'search-input'] });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onCommit).toHaveBeenCalledWith('damson');
  });

  it('UIC-SELECT-FIELD-3.5 finds an option by a keyword it does not show', async () => {
    const user = userEvent.setup();
    const options = [
      { id: 'ab', label: 'Aubergine', description: 'Purple', keywords: ['Eggplant', 'SKU-17'] },
      { id: 'co', label: 'Courgette', description: 'Green' },
    ];
    render(<SelectField label="Crop" options={options} isFilterable />);
    await user.click(screen.getByRole('button', { name: /Crop$/ }));
    await user.keyboard('eggpl');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Aubergine Purple' })).not.toHaveTextContent(
      'Eggplant',
    );
    await user.clear(screen.getByRole('searchbox'));
    await user.keyboard('sku-17');
    expect(screen.getByRole('option')).toHaveTextContent('Aubergine');
  });

  it('UIC-SELECT-FIELD-3.5 reopens with an empty filter and says when nothing matches', async () => {
    const user = userEvent.setup();
    render(<SelectField label="Fruit" options={orchard} defaultValue="damson" />);
    await user.click(trigger('Damson Fruit'));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    await user.keyboard('xyz');
    expect(document.querySelector('.ui-select-field__empty')).toHaveTextContent('No results');
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain(
      'No results',
    );
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', { slots: ['empty'] });
    // Leave the filter as it opened, so its unmount does not trigger a late change event.
    await user.clear(screen.getByRole('searchbox'));
  });

  it('UIC-SELECT-FIELD-3.5 draws no filter for a short list unless asked', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SelectField label="Fruit" options={fruit} />);
    await user.click(trigger());
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    unmount();
    render(<SelectField label="Fruit" options={fruit} isFilterable />);
    await user.click(trigger());
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-3.5 draws no filter for a long list told not to filter', async () => {
    const user = userEvent.setup();
    render(<SelectField label="Fruit" options={orchard} isFilterable={false} />);
    await user.click(trigger());
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-3.5 leaves the keys of a composed word in the filter to the input method', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<SelectField label="Fruit" options={orchard} defaultValue="kiwi" onCommit={onCommit} />);
    await user.click(trigger('Kiwi Fruit'));
    const search = screen.getByRole('searchbox');
    await user.type(search, 'man');
    await waitFor(() => expect(search).toHaveAttribute('aria-activedescendant'));
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(search, { key: 'Enter', keyCode: 229 });
    expect(onCommit).not.toHaveBeenCalled();
    expect(search).toBeInTheDocument();
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    const isUnhandled = fireEvent.keyDown(search, { key: 'Escape', isComposing: true });
    expect(isUnhandled).toBe(false);
    expect(search).toHaveValue('man');
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('mango');
  });

  it('UIC-SELECT-FIELD-3.6 opens the filter from a printable key without changing the value', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<SelectField label="Fruit" options={orchard} defaultValue="kiwi" onCommit={onCommit} />);
    act(() => trigger('Kiwi Fruit').focus());
    await user.keyboard('m');
    const search = screen.getByRole('searchbox');
    expect(search).toHaveValue('m');
    expect(optionNames()).toEqual(['damson', 'lime', 'mango']);
    await user.keyboard('a');
    expect(search).toHaveValue('ma');
    expect(onCommit).not.toHaveBeenCalled();
    await user.keyboard('{Escape}{Escape}');
    expect(trigger('Kiwi Fruit')).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-3.6 leaves a key an input method composition owns on the closed trigger', () => {
    render(<SelectField label="Fruit" options={orchard} defaultValue="kiwi" />);
    const button = trigger('Kiwi Fruit');
    act(() => button.focus());
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(button, { key: 'm', keyCode: 229 });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    fireEvent.keyDown(button, { key: 'm', isComposing: true });
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-3.6 opens on Space without seeding, and keeps type-to-select on short lists', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SelectField label="Fruit" options={orchard} />);
    act(() => trigger().focus());
    await user.keyboard(' ');
    expect(screen.getByRole('searchbox')).toHaveValue('');
    await user.keyboard('{Escape}');
    unmount();
    const onCommit = vi.fn();
    render(<SelectField label="Fruit" options={fruit} onCommit={onCommit} />);
    act(() => trigger().focus());
    await user.keyboard('f');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onCommit).toHaveBeenCalledWith('fig');
  });

  it('UIC-SELECT-FIELD-7.3 renders only the options in view of a virtualized list', async () => {
    stubListLayout();
    const user = userEvent.setup();
    const many: SelectFieldOption[] = Array.from({ length: 300 }, (_, index) => ({
      id: `item-${index}`,
      label: `Item ${index}`,
    }));
    render(
      <SelectField
        label="Fruit"
        options={many}
        isFilterable={false}
        virtualized
        defaultValue="item-0"
      />,
    );
    await user.click(trigger('Item 0 Fruit'));
    const rendered = screen.getAllByRole('option');
    expect(rendered.length).toBeGreaterThan(0);
    expect(rendered.length).toBeLessThan(50);
    expect(rendered[0]).toHaveAttribute('aria-setsize', '300');
    expect(rendered[0]?.parentElement?.style.position).toBe('absolute');
    await user.keyboard('{End}');
    expect(screen.getByRole('option', { name: 'Item 299' })).toHaveFocus();
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', { slots: ['listbox', 'option'] });
  });

  it('UIC-SELECT-FIELD-7.3 draws no unchanged option row again while the filter text changes', async () => {
    stubListLayout();
    const user = userEvent.setup();
    let reads = 0;
    // A row reads its option's disabled state each time it is drawn, mounted or not.
    const many = Array.from({ length: 300 }, (_, index) => {
      const option = { id: `item-${index}`, label: `Item ${index}` };
      return Object.defineProperty(option, 'isDisabled', {
        get: () => ((reads += 1), false),
        enumerable: true,
      }) as SelectFieldOption;
    });
    render(<SelectField label="Fruit" options={many} isFilterable virtualized />);
    await user.click(trigger(/Fruit$/));
    const search = await screen.findByRole('searchbox');
    expect(reads).toBeGreaterThanOrEqual(many.length);
    reads = 0;
    await user.type(search, 'Item 4');
    expect(screen.getAllByRole('option')[0]).toHaveAccessibleName('Item 4');
    expect(reads).toBeLessThan(many.length / 10);
  });

  it.each([
    { count: 100, virtualized: undefined, isVirtual: false },
    { count: 101, virtualized: undefined, isVirtual: true },
    { count: 101, virtualized: false, isVirtual: false },
    { count: 20, virtualized: true, isVirtual: true },
  ])(
    'UIC-SELECT-FIELD-7.3 renders a list over 100 options virtualized unless told not to ($count, $virtualized)',
    async ({ count, virtualized, isVirtual }) => {
      stubListLayout();
      const user = userEvent.setup();
      render(
        <SelectField
          label="Fruit"
          options={items(count)}
          isFilterable={false}
          virtualized={virtualized}
          defaultValue="item-0"
        />,
      );
      await user.click(trigger('Item 0 Fruit'));
      const listbox = screen.getByRole('listbox');
      expect(listbox.dataset.virtualized !== undefined).toBe(isVirtual);
      const rendered = within(listbox).getAllByRole('option');
      expect(rendered.length < count).toBe(isVirtual);
      // A virtual list announces the whole count; a full one has every option in the page.
      if (isVirtual) expect(rendered[0]).toHaveAttribute('aria-setsize', String(count));
    },
  );

  it('UIC-SELECT-FIELD-7.3 keeps the highlight when options arrive past 100 in the open list', async () => {
    // Without sizes the virtualized list of the last opening draws every option, which is slow.
    stubListLayout();
    const user = userEvent.setup();
    const { rerender } = render(<SelectField label="Fruit" options={items(100)} />);
    await user.click(trigger());
    const search = screen.getByRole('searchbox');
    await user.keyboard('{ArrowDown>2/}');
    const highlighted = () =>
      document.getElementById(search.getAttribute('aria-activedescendant') ?? '');
    const option = highlighted();
    expect(option).toHaveAccessibleName(/^Item \d$/);
    rerender(<SelectField label="Fruit" options={items(101)} />);
    expect(highlighted()).toBe(option);
    // The next opening takes the long list's way.
    expect(screen.getByRole('listbox')).not.toHaveAttribute('data-virtualized');
    await user.keyboard('{Escape}');
    await user.click(trigger());
    expect(screen.getByRole('listbox')).toHaveAttribute('data-virtualized', 'true');
  });
});
