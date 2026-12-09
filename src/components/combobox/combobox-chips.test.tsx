import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { inShadow, ShadowHost } from '../../../test/shadow-fixtures.js';
import { FolderGlyph, PlusGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Combobox, ComboboxField, type ComboboxItem, type ComboboxOption } from './combobox.js';

// The names a combobox gives its TagGroup chips (UIC-COMBOBOX-3.8).
const chipNames = {
  'ui-tag-group__tag': 'combobox-chip',
  'ui-tag-group__remove': 'combobox-chip-remove',
};

const cities: ComboboxOption[] = ['Paris', 'Lima', 'Oslo', 'Lisbon'].map((name) => ({
  id: name.toLowerCase(),
  label: name,
}));

function* fruitItems(): Generator<ComboboxItem> {
  yield { id: 'a', label: 'Apple' };
  yield { id: 2, label: 'Banana' };
  yield { id: 'citrus', label: 'Citrus', options: [{ id: 'lemon', label: 'Lemon' }] };
}

/** A reusable iterable that counts how often it is read. */
function countedItems(items: readonly ComboboxItem[]) {
  const source = {
    reads: 0,
    *[Symbol.iterator]() {
      source.reads += 1;
      yield* items;
    },
  };
  return source;
}

function chipLabels() {
  return within(screen.getByRole('grid', { name: 'Fruit selected values' }))
    .getAllByRole('row')
    .map((row) => row.textContent);
}

const view = (items: Iterable<ComboboxItem>, description: string) => (
  <Combobox
    aria-label="Fruit"
    aria-describedby={description}
    selectionMode="multiple"
    items={items}
    defaultValue={['a']}
  />
);

describe('Combobox suggestion sources', () => {
  it('UIC-COMBOBOX-2.9 reads a generator once for the chips, the list and the chosen keys', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Combobox
        aria-label="Fruit"
        selectionMode="multiple"
        defaultItems={fruitItems()}
        defaultValue={['a', 'lemon']}
        onChange={onChange}
      />,
    );
    expect(chipLabels()).toEqual(['Apple', 'Lemon']);
    await user.click(screen.getByRole('combobox'));
    await user.keyboard('{ArrowDown}');
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('group', { name: 'Citrus' })).toBeInTheDocument();
    await user.click(within(listbox).getByRole('option', { name: 'Banana' }));
    expect(onChange).toHaveBeenLastCalledWith(['a', 'lemon', 2], { reason: 'select' });
    await user.keyboard('{Escape}');
    expect(chipLabels()).toEqual(['Apple', 'Lemon', 'Banana']);
  });

  it('UIC-COMBOBOX-2.9 reads a source again only when it is replaced', () => {
    const first = countedItems([{ id: 'a', label: 'Apple' }]);
    const { rerender } = render(view(first, 'One'));
    rerender(view(first, 'Two'));
    expect(first.reads).toBe(1);
    expect(chipLabels()).toEqual(['Apple']);
    rerender(view(countedItems([{ id: 'a', label: 'Apricot' }]), 'Two'));
    expect(chipLabels()).toEqual(['Apricot']);
  });
});

function Cities() {
  const [value, setValue] = useState<Key[]>(['paris', 'lima', 'oslo']);
  return (
    <Combobox
      aria-label="Cities"
      selectionMode="multiple"
      defaultItems={cities}
      value={value}
      onChange={setValue}
    />
  );
}

function Remote() {
  const [items, setItems] = useState(cities);
  return (
    <Combobox
      aria-label="Cities"
      selectionMode="multiple"
      items={items}
      defaultValue={['ghost']}
      onInputChange={(text) =>
        setItems(cities.filter((city) => city.label.toLowerCase().includes(text.toLowerCase())))
      }
    />
  );
}

const chips = () => screen.getByRole('grid', { name: 'Cities selected values' });

describe('Combobox chips', () => {
  it.each(['xs', 'sm'] as const)(
    'UIC-COMBOBOX-1.2 UIC-COMBOBOX-3.1 picks several options and shows them as chips at %s',
    async (size) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <Combobox
          aria-label="Cities"
          selectionMode="multiple"
          defaultItems={cities}
          onChange={onChange}
          size={size}
        />,
      );
      const combobox = screen.getByRole('combobox', { name: 'Cities' });
      await user.type(combobox, 'li');
      await user.click(await screen.findByRole('option', { name: 'Lima' }));
      expect(onChange).toHaveBeenLastCalledWith(['lima'], { reason: 'select' });
      // The list stays open for more choices and the typed text clears.
      expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true');
      expect(combobox).toHaveValue('');
      expect(screen.getByRole('option', { name: 'Lima' })).toHaveAttribute('aria-selected', 'true');
      await user.click(screen.getByRole('option', { name: 'Oslo' }));
      expect(onChange).toHaveBeenLastCalledWith(['lima', 'oslo'], { reason: 'select' });
      // React Aria hides everything but the input and the list while the list is open.
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

      const chips = screen.getByRole('grid', { name: 'Cities selected values' });
      const group = chips.closest('.ui-combobox__chips');
      expect(group).toHaveClass('ui-tag-group');
      expect(group).toHaveAttribute('data-size', 'sm');
      expect(group?.parentElement).toHaveClass('ui-combobox__entry');
      expect(group?.parentElement?.parentElement).toHaveClass('ui-combobox__field');
      expect(
        within(chips)
          .getAllByRole('row')
          .map((row) => row.textContent),
      ).toEqual(['Lima', 'Oslo']);
      expectHooksMatchSpec(document.body, 'COMBOBOX', { slots: ['chips'], dataSlots: chipNames });
    },
  );

  it('UIC-COMBOBOX-3.1 moves focus to the input when the last chip is removed', async () => {
    const user = userEvent.setup();
    render(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        defaultItems={cities}
        defaultValue={['lima', 'oslo']}
      />,
    );
    const [first] = within(chips()).getAllByRole('row');
    await user.click(requireDefined(first));
    await user.keyboard('{Delete}');
    const [last] = within(chips()).getAllByRole('row');
    expect(last).toHaveFocus();
    await user.keyboard('{Backspace}');
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Cities' })).toHaveFocus();
  });

  it('UIC-COMBOBOX-3.1 moves focus to the input when the last remove button is pressed', async () => {
    const user = userEvent.setup();
    render(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        defaultItems={cities}
        defaultValue={['lima']}
      />,
    );
    const remove = within(chips()).getByRole('button');
    remove.focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Cities' })).toHaveFocus();
  });

  it('UIC-COMBOBOX-3.1 names the chips after an element named by aria-labelledby or a field label', async () => {
    render(
      <>
        <h2 id="cities-heading">Cities</h2>
        <Combobox
          aria-labelledby="cities-heading"
          selectionMode="multiple"
          defaultItems={cities}
          defaultValue={['lima']}
        />
        <ComboboxField
          label="Towns"
          selectionMode="multiple"
          defaultItems={cities}
          defaultValue={['oslo']}
        />
      </>,
    );
    expect(await screen.findByRole('grid', { name: 'Cities selected values' })).toBeInTheDocument();
    expect(await screen.findByRole('grid', { name: 'Towns selected values' })).toBeInTheDocument();
  });

  it('UIC-COMBOBOX-3.1 reads aria-labelledby in its own shadow root, not a same-id element outside', async () => {
    render(
      <>
        <h2 id="cities-heading">Decoy</h2>
        <ShadowHost name="chips">
          <h2 id="cities-heading">Cities</h2>
          <Combobox
            aria-labelledby="cities-heading"
            selectionMode="multiple"
            defaultItems={cities}
            defaultValue={['lima']}
          />
        </ShadowHost>
      </>,
    );
    expect(
      await inShadow('chips').findByRole('grid', { name: 'Cities selected values' }),
    ).toBeInTheDocument();
  });

  it('UIC-COMBOBOX-1.4 UIC-COMBOBOX-3.1 clears the typed text of a multiple combobox and keeps its chips', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        defaultItems={cities}
        defaultValue={['lima']}
        onChange={onChange}
      />,
    );
    const combobox = screen.getByRole('combobox', { name: 'Cities' });
    await user.type(combobox, 'pa');
    // The open list hides the rest of the field from assistive technology, so find the hook.
    await user.click(requireDefined(container.querySelector<HTMLElement>('.ui-combobox__clear')));
    expect(combobox).toHaveValue('');
    expect(combobox).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    expect(within(chips).getByRole('row')).toHaveTextContent('Lima');
  });

  it('UIC-COMBOBOX-3.1 removes a chip by its button or by Backspace', async () => {
    const user = userEvent.setup();
    render(<Cities />);
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    await user.click(htmlElement(within(chips).getAllByRole('button', { name: /^Remove/ })[1]));
    expect(
      within(chips)
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual(['Paris', 'Oslo']);
    within(chips).getByRole('row', { name: 'Paris' }).focus();
    await user.keyboard('{Backspace}');
    expect(
      within(chips)
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual(['Oslo']);
  });

  it('UIC-COMBOBOX-3.1 keeps the label of a chosen option the caller filtered out', async () => {
    const user = userEvent.setup();
    render(<Remote />);
    // A key no suggestion lists shows itself.
    expect(within(chips()).getByRole('row', { name: 'ghost' })).toBeInTheDocument();
    await user.type(screen.getByRole('combobox'), 'lis');
    await user.click(await screen.findByRole('option', { name: 'Lisbon' }));
    await user.type(screen.getByRole('combobox'), 'par');
    expect(screen.queryByRole('option', { name: 'Lisbon' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(
      within(chips())
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual(['ghost', 'Lisbon']);
  });

  it('UIC-COMBOBOX-3.1 offers no removal while read-only', () => {
    render(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        defaultItems={cities}
        defaultValue={['lima']}
        isReadOnly
      />,
    );
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    expect(within(chips).queryByRole('button')).not.toBeInTheDocument();
  });

  it('UIC-COMBOBOX-3.5 draws each chip with its option icon', () => {
    const { container } = render(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        defaultItems={[
          { id: 'paris', label: 'Paris', icon: FolderGlyph },
          { id: 'lima', label: 'Lima', icon: <svg role="img" aria-label="Flag" /> },
          { id: 'oslo', label: 'Oslo' },
        ]}
        defaultValue={['paris', 'lima', 'oslo']}
      />,
    );
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    const paris = within(chips).getByRole('row', { name: 'Paris' });
    expect(paris.querySelector('.ui-combobox__chip-icon')).toHaveAttribute('aria-hidden', 'true');
    expect(paris.querySelector('[data-glyph="folder"]')).not.toBeNull();
    const lima = within(chips).getByRole('row', { name: 'Lima' });
    expect(
      within(lima)
        .getByRole('img', { name: 'Flag', hidden: true })
        .closest('.ui-combobox__chip-icon'),
    ).not.toBeNull();
    const oslo = within(chips).getByRole('row', { name: 'Oslo' });
    expect(oslo.querySelector('.ui-combobox__chip-icon')).toBeNull();
    expectHooksMatchSpec(container, 'COMBOBOX', {
      slots: ['chips', 'chip-icon'],
      dataSlots: chipNames,
    });
  });
  it('UIC-COMBOBOX-3.8 names the chips, their remove buttons and the input after them', () => {
    const { rerender } = render(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        defaultItems={[
          { id: 'paris', label: 'Paris' },
          { id: 'oslo', label: 'Oslo' },
        ]}
        defaultValue={['paris']}
      />,
    );
    const chip = screen.getByRole('row', { name: 'Paris' });
    expect(chip).toHaveAttribute('data-slot', 'combobox-chip');
    expect(within(chip).getByRole('button', { name: 'Remove Paris' })).toHaveAttribute(
      'data-slot',
      'combobox-chip-remove',
    );
    expect(screen.getByRole('combobox', { name: 'Cities' })).toHaveAttribute(
      'data-slot',
      'combobox-chip-input',
    );
    rerender(
      <Combobox
        key="single"
        aria-label="Cities"
        defaultItems={[{ id: 'paris', label: 'Paris' }]}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Cities' })).toHaveAttribute(
      'data-slot',
      'combobox-input',
    );
  });

  it('UIC-COMBOBOX-3.1 UIC-COMBOBOX-3.5 keeps the latest icon when suggestions change', () => {
    const option: ComboboxOption = { id: 'paris', label: 'Paris', icon: FolderGlyph };
    const { rerender } = render(
      <Combobox aria-label="Cities" selectionMode="multiple" items={[option]} value={['paris']} />,
    );
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    expect(chips.querySelector('[data-glyph="folder"]')).not.toBeNull();
    rerender(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        items={[{ ...option, icon: PlusGlyph }]}
        value={['paris']}
      />,
    );
    expect(chips.querySelector('[data-glyph="plus"]')).not.toBeNull();
    rerender(
      <Combobox aria-label="Cities" selectionMode="multiple" items={[]} value={['paris']} />,
    );
    expect(within(chips).getByRole('row', { name: 'Paris' })).toBeInTheDocument();
    expect(chips.querySelector('[data-glyph="plus"]')).not.toBeNull();
    expect(chips.querySelector('[data-glyph="folder"]')).toBeNull();
  });
  it('UIC-COMBOBOX-3.1 releases remembered options when a selection is removed', () => {
    const { rerender } = render(
      <Combobox aria-label="Cities" selectionMode="multiple" items={cities} value={['paris']} />,
    );
    rerender(<Combobox aria-label="Cities" selectionMode="multiple" items={[]} value={[]} />);
    rerender(
      <Combobox aria-label="Cities" selectionMode="multiple" items={[]} value={['paris']} />,
    );
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    expect(within(chips).getByRole('row', { name: 'paris' })).toBeInTheDocument();
  });
});

describe('Combobox known options', () => {
  const known: ComboboxOption[] = [{ id: 'oslo', label: 'Oslo', icon: FolderGlyph }];

  it('UIC-COMBOBOX-3.7 names a chosen id the suggestions leave out with its known option', () => {
    const { rerender } = render(
      <Combobox aria-label="Cities" items={[]} knownOptions={known} value="oslo" />,
    );
    expect(screen.getByRole('combobox')).toHaveValue('Oslo');
    rerender(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        items={[]}
        knownOptions={known}
        value={['oslo', 'rome']}
      />,
    );
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    const oslo = within(chips).getByRole('row', { name: 'Oslo' });
    expect(oslo.querySelector('.ui-combobox__chip-icon')).not.toBeNull();
    expect(within(chips).getByRole('row', { name: 'rome' })).toBeInTheDocument();
  });

  it('UIC-COMBOBOX-3.7 lists suggestions over known options and never lists the known ones', async () => {
    const user = userEvent.setup();
    const listed = [{ id: 'oslo', label: 'Oslo city' }, ...cities.slice(0, 1)];
    render(
      <Combobox
        aria-label="Cities"
        selectionMode="multiple"
        items={listed}
        knownOptions={[...known, { id: 'rome', label: 'Rome' }]}
        value={['oslo']}
      />,
    );
    const chips = screen.getByRole('grid', { name: 'Cities selected values' });
    expect(within(chips).getByRole('row', { name: 'Oslo city' })).toBeInTheDocument();
    await user.click(screen.getByRole('combobox'));
    await user.keyboard('{ArrowDown}');
    const names = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(names).toEqual(['Oslo city', 'Paris']);
  });

  it('UIC-COMBOBOX-3.1 shows a repeated id once and reports the list without it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ComboboxField
        label="Cities"
        selectionMode="multiple"
        defaultItems={cities}
        value={['lima', 'lima', 'oslo']}
        onChange={onChange}
      />,
    );
    expect(
      within(chips())
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual(['Lima', 'Oslo']);
    await user.type(screen.getByRole('combobox', { name: 'Cities' }), 'par');
    await user.click(await screen.findByRole('option', { name: 'Paris' }));
    expect(onChange).toHaveBeenLastCalledWith(['lima', 'oslo', 'paris']);
  });
});
