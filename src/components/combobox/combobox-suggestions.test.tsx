import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize, stubSizes } from '../../../test/element-size.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { recordIntersections } from '../../../test/observers.js';
import { groupedFruit } from '../../../test/option-fixtures.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { PortalContainerProvider } from '../portal/portal.js';
import { Combobox, type ComboboxItem, type ComboboxOption } from './combobox.js';

function input() {
  return screen.getByRole('combobox');
}

const names = () =>
  screen
    .getAllByRole('option')
    .map((option) => option.querySelector('.ui-combobox__option-label')?.textContent);

function Destinations() {
  const [options, setOptions] = useState<ComboboxOption[]>([{ id: 'paris', label: 'Paris' }]);
  const [chosen, setChosen] = useState<Key | null>(null);
  return (
    <>
      <Combobox
        aria-label="Destination"
        items={options}
        value={chosen}
        onChange={setChosen}
        onCreateOption={(text) => {
          setOptions((current) => [...current, { id: text.toLowerCase(), label: text }]);
          setChosen(text.toLowerCase());
        }}
      />
      <output>{String(chosen)}</output>
    </>
  );
}

const cities = (length: number): ComboboxOption[] =>
  Array.from({ length }, (_, index) => ({ id: index, label: `City ${index}` }));

const pagedCities = (count: number) => (
  <Combobox aria-label="City" items={cities(count)} onLoadMore={vi.fn()} />
);

function optionTexts() {
  return screen.getAllByRole('option').map((option) => option.textContent);
}

describe('Combobox suggestions', () => {
  it('UIC-COMBOBOX-2.1 draws an option description of zero and none for empty content', async () => {
    const user = userEvent.setup();
    const stock: ComboboxItem[] = [
      { id: 'pears', label: 'Pears', description: 0 },
      { id: 'figs', label: 'Figs', description: false },
    ];
    render(<Combobox aria-label="Fruit" defaultItems={stock} />);
    await user.click(input());
    await user.keyboard('{ArrowDown}');
    const listbox = await screen.findByRole('listbox');
    const pears = within(listbox).getByRole('option', { name: 'Pears 0' });
    expect(pears.querySelector('.ui-combobox__option-description')).toHaveTextContent('0');
    const figs = within(listbox).getByRole('option', { name: 'Figs' });
    expect(figs.querySelector('.ui-combobox__option-description')).toBeNull();
  });

  it('UIC-COMBOBOX-2.1 checks the selected option after its content', async () => {
    const user = userEvent.setup();
    render(<Combobox aria-label="Fruit" defaultItems={groupedFruit} defaultValue="banana" />);
    await user.click(input());
    await user.keyboard('{ArrowDown}');
    const listbox = await screen.findByRole('listbox');
    const banana = within(listbox).getByRole('option', { name: 'Banana' });
    const indicator = banana.lastElementChild;
    expect(indicator).toHaveClass('ui-combobox__option-indicator');
    expect(indicator).toHaveAttribute('aria-hidden', 'true');
    expect(indicator).toHaveAttribute('data-slot', 'combobox-item-indicator');
    const apple = within(listbox).getByRole('option', { name: 'Apple Crisp' });
    expect(apple.querySelector('.ui-combobox__option-indicator')).toBeNull();
  });

  it('UIC-COMBOBOX-2.1 draws options with icon, label and description, grouped in sections', async () => {
    const user = userEvent.setup();
    render(<Combobox aria-label="Fruit" defaultItems={groupedFruit} />);
    await user.click(input());
    await user.keyboard('{ArrowDown}');
    const listbox = await screen.findByRole('listbox');
    const apple = within(listbox).getByRole('option', { name: 'Apple Crisp' });
    expect(apple).not.toHaveAttribute('aria-labelledby');
    expect([...apple.children].map((child) => child.getAttribute('class'))).toEqual([
      'ui-icon ui-combobox__option-icon',
      'ui-combobox__option-label',
      'ui-combobox__option-description',
    ]);
    const citrus = within(listbox).getByRole('group', { name: 'Citrus' });
    expect(citrus).toHaveClass('ui-combobox__section');
    expect(citrus.querySelector('.ui-combobox__section-header')).toHaveTextContent('Citrus');
    expect(within(citrus).getByRole('option', { name: 'Lime' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expectHooksMatchSpec(document.body, 'COMBOBOX', {
      slots: [
        'popover',
        'listbox',
        'section',
        'section-header',
        'option',
        'option-icon',
        'option-label',
        'option-description',
      ],
    });
  });

  it('UIC-COMBOBOX-2.2 filters its own suggestions, ignoring case, and leaves given items alone', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Combobox aria-label="Fruit" defaultItems={groupedFruit} />);
    await user.click(input());
    await user.keyboard('AN');
    await screen.findByRole('listbox');
    expect(names()).toEqual(['Banana', 'Orange']);
    await user.clear(input());
    await user.keyboard('le');
    expect(names()).toEqual(['Apple', 'Lemon']);
    expect(screen.getByRole('group', { name: 'Citrus' })).toBeInTheDocument();
    await user.keyboard('m');
    expect(names()).toEqual(['Lemon']);
    unmount();

    let respond!: () => void;
    function Remote() {
      const [query, setQuery] = useState('');
      const [items, setItems] = useState<ComboboxOption[]>([]);
      const [pending, setPending] = useState(false);
      return (
        <Combobox
          aria-label="City"
          items={items}
          inputValue={query}
          loadingState={pending ? 'loading' : undefined}
          onInputChange={(value) => {
            setQuery(value);
            setPending(true);
            respond = () => {
              setItems([
                { id: 'oslo', label: 'Oslo' },
                { id: 'lima', label: 'Lima' },
              ]);
              setPending(false);
            };
          }}
        />
      );
    }
    render(<Remote />);
    await user.click(input());
    await user.keyboard('z');
    expect(input()).toHaveAttribute('aria-busy', 'true');
    act(() => respond());
    await waitFor(() => expect(names()).toEqual(['Oslo', 'Lima']));
    expect(input()).not.toHaveAttribute('aria-busy');
  });

  it('UIC-COMBOBOX-2.4 highlights options by keyboard, skips disabled ones and picks with Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Combobox aria-label="Fruit" defaultItems={groupedFruit} onChange={onChange} />);
    await user.click(input());
    await user.keyboard('l');
    // Apple, then Lemon and the disabled Lime under Citrus.
    await user.keyboard('{ArrowDown}');
    const apple = await screen.findByRole('option', { name: /^Apple/ });
    expect(input()).toHaveAttribute('aria-activedescendant', apple.id);
    expect(apple).toHaveAttribute('data-focused', 'true');
    await user.keyboard('{ArrowDown}');
    const lemon = screen.getByRole('option', { name: 'Lemon' });
    expect(input()).toHaveAttribute('aria-activedescendant', lemon.id);
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveAttribute('aria-activedescendant', lemon.id);
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveAttribute('aria-activedescendant', apple.id);
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(input()).toHaveValue('Lemon');
    expect(onChange).toHaveBeenLastCalledWith('lemon', { reason: 'select' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Lime' }));
    expect(input()).toHaveValue('Lemon');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input()).toHaveValue('Lemon');
  });

  it.each(['xs', 'sm', 'md', 'lg'] as const)(
    'UIC-COMBOBOX-1.2 publishes %s on its portalled suggestion list',
    async (size) => {
      const user = userEvent.setup();
      render(<Combobox aria-label="Fruit" defaultItems={groupedFruit} size={size} />);
      await user.click(screen.getByRole('button', { name: /Show suggestions/ }));
      const list = await screen.findByRole('listbox');
      expect(list.closest('.ui-combobox__popover')).toHaveAttribute('data-size', size);
      expectHooksMatchSpec(document.body, 'COMBOBOX');
    },
  );

  it('UIC-COMBOBOX-2.6 opens an empty list with the empty state', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Combobox aria-label="Fruit" defaultItems={groupedFruit} />);
    await user.click(input());
    await user.keyboard('zz');
    expect(await screen.findByRole('listbox')).toHaveAttribute('data-empty', 'true');
    expect(document.querySelector('.ui-combobox__empty')).toHaveTextContent('No results');
    expectHooksMatchSpec(document.body, 'COMBOBOX', { slots: ['empty'] });
    rerender(
      <UiProvider messages={{ noResults: 'Nothing grows here' }}>
        <Combobox aria-label="Fruit" defaultItems={groupedFruit} />
      </UiProvider>,
    );
    await user.click(input());
    await user.keyboard('{Control>}a{/Control}zz');
    await screen.findByRole('listbox');
    expect(document.querySelector('.ui-combobox__empty')).toHaveTextContent('Nothing grows here');
  });

  it('UIC-COMBOBOX-2.7 stacks the popover on the dropdown layer', async () => {
    const user = userEvent.setup();
    render(
      <PortalContainerProvider layerZIndex={{ dropdown: 777 }}>
        <Combobox aria-label="Fruit" defaultItems={groupedFruit} />
      </PortalContainerProvider>,
    );
    await user.click(input());
    await user.keyboard('{ArrowDown}');
    await screen.findByRole('listbox');
    const popover = document.querySelector<HTMLElement>('.ui-combobox__popover');
    expect(popover).toHaveAttribute('data-layer', 'dropdown');
    expect(popover?.style.zIndex).toBe('777');
    expect(popover).toHaveAttribute('data-trigger', 'ComboBox');
    expect(popover).toContainElement(screen.getByRole('listbox'));
    expect(screen.getByRole('listbox')).toHaveClass('ui-combobox__listbox');
  });

  it('UIC-COMBOBOX-3.2 adds an action row for typed text no option has as label', async () => {
    const user = userEvent.setup();
    const onCreateOption = vi.fn();
    const onChange = vi.fn();
    render(
      <Combobox
        aria-label="Fruit"
        defaultItems={groupedFruit}
        onCreateOption={onCreateOption}
        onChange={onChange}
      />,
    );
    await user.type(input(), 'Kiwi');
    const create = await screen.findByRole('option', { name: 'Add “Kiwi”' });
    expect(create).toHaveClass('ui-combobox__create');
    expect(screen.getByRole('listbox')).not.toHaveAttribute('data-empty');
    expectHooksMatchSpec(document.body, 'COMBOBOX', { slots: ['create'] });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onCreateOption).toHaveBeenCalledWith('Kiwi');
    expect(onChange).not.toHaveBeenCalledWith(expect.stringContaining('Kiwi'));

    await user.clear(input());
    await user.type(input(), 'lemon ');
    await screen.findByRole('listbox');
    expect(screen.queryByRole('option', { name: /^Add/ })).not.toBeInTheDocument();
    await user.clear(input());
    await user.type(input(), 'Lem');
    await user.click(screen.getByRole('option', { name: 'Add “Lem”' }));
    expect(onCreateOption).toHaveBeenLastCalledWith('Lem');
  });

  it('UIC-COMBOBOX-3.2 shows the created option once the caller adds and selects it', async () => {
    const user = userEvent.setup();
    render(<Destinations />);
    await user.type(input(), 'Kyoto');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('kyoto');
    expect(input()).toHaveValue('Kyoto');
    expect(input()).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-COMBOBOX-4.1 renders a long list virtualized and reaches its end by keyboard', async () => {
    stubElementSize(200, 160);
    // jsdom lays nothing out; rows measure as 32 pixels high, as the reference sheet draws them.
    stubSizes({ '*': { scrollHeight: 32, scrollWidth: 200 } });
    const user = userEvent.setup();
    const many: ComboboxOption[] = Array.from({ length: 300 }, (_, index) => ({
      id: index,
      label: `City ${index}`,
    }));
    render(<Combobox aria-label="City" defaultItems={many} virtualized />);
    await user.click(input());
    await user.keyboard('{ArrowDown}');
    const options = await screen.findAllByRole('option');
    expect(options.length).toBeLessThan(40);
    expect(options[0]).toHaveAttribute('aria-setsize', '300');
    expect(options[0]).toHaveClass('ui-combobox__option');
    expect(options[0]?.parentElement?.style.position).toBe('absolute');
    await user.keyboard('{Escape}');
    // Arrow Up opens the list on its last option.
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveAttribute(
      'aria-activedescendant',
      (await screen.findByRole('option', { name: 'City 299' })).id,
    );
  });

  it('UIC-COMBOBOX-4.1 keeps the list and its highlight as pages bring it past 100 options', async () => {
    recordIntersections();
    const user = userEvent.setup();
    const { rerender } = render(pagedCities(50));
    await user.click(input());
    await user.keyboard('{ArrowDown}{ArrowDown}');
    const list = await screen.findByRole('listbox');
    const highlighted = input().getAttribute('aria-activedescendant');
    expect(highlighted).toBeTruthy();
    for (const count of [100, 150]) {
      rerender(pagedCities(count));
      expect(screen.getByRole('listbox')).toBe(list);
      expect(document.getElementById(highlighted ?? '')).toBeInTheDocument();
      expect(input()).toHaveAttribute('aria-activedescendant', highlighted);
    }
  });

  it.each([
    { count: 100, virtualized: undefined, isVirtual: false },
    { count: 150, virtualized: undefined, isVirtual: true },
    { count: 150, virtualized: false, isVirtual: false },
  ])(
    'UIC-COMBOBOX-4.1 renders over 100 suggestions virtualized unless told not to ($count, $virtualized)',
    async ({ count, virtualized, isVirtual }) => {
      stubElementSize(200, 160);
      stubSizes({ '*': { scrollHeight: 32, scrollWidth: 200 } });
      const user = userEvent.setup();
      render(<Combobox aria-label="City" defaultItems={cities(count)} virtualized={virtualized} />);
      await user.click(input());
      await user.keyboard('{ArrowDown}');
      const options = within(await screen.findByRole('listbox')).getAllByRole('option');
      expect(options.length < count).toBe(isVirtual);
      // A virtual list announces the whole count; a full one has every option in the page.
      if (isVirtual) expect(options[0]).toHaveAttribute('aria-setsize', String(count));
    },
  );

  it('UIC-COMBOBOX-4.2 ends the list with a loading row that asks for more in view', async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    function Paged({ isLoading, items }: { isLoading: boolean; items: ComboboxOption[] }) {
      return (
        <Combobox
          aria-label="City"
          items={items}
          onLoadMore={onLoadMore}
          loadingState={isLoading ? 'loadingMore' : undefined}
        />
      );
    }
    const page = [{ id: 'oslo', label: 'Oslo' }];
    const { rerender } = render(<Paged isLoading={false} items={page} />);
    await user.click(input());
    await user.keyboard('{ArrowDown}');
    await screen.findByRole('listbox');
    act(() => intersections.reportInView(intersections.observed.at(-1)));
    const asked = onLoadMore.mock.calls.length;
    expect(asked).toBeGreaterThan(0);
    rerender(<Paged isLoading items={page} />);
    // React Aria reports the row in view again while the request runs: nothing more is asked.
    act(() => intersections.reportInView(intersections.observed.at(-1)));
    expect(onLoadMore).toHaveBeenCalledTimes(asked);
    const row = document.querySelector('.ui-combobox__load-more');
    expect(row).toHaveTextContent('Loading');
    expectHooksMatchSpec(document.body, 'COMBOBOX', { slots: ['load-more'] });
    rerender(<Paged isLoading items={[]} />);
    expect(document.querySelector('.ui-combobox__empty')).toBeNull();
    expect(screen.getByRole('listbox')).toHaveTextContent(/^Loading$/);
  });

  it('UIC-COMBOBOX-4.3 marks the typed text in option labels', async () => {
    const user = userEvent.setup();
    render(<Combobox aria-label="Fruit" defaultItems={groupedFruit} highlightMatches />);
    await user.type(input(), 'an');
    await screen.findByRole('listbox');
    const marks = [...document.querySelectorAll('.ui-combobox__option-label mark.ui-text-match')];
    // Adjacent matches share one mark.
    expect(marks.map((mark) => mark.textContent)).toEqual(['anan', 'an']);
    expect(screen.getByRole('option', { name: 'Banana' })).toBeInTheDocument();
  });

  it('UIC-COMBOBOX-4.4 draws custom option content from the option and its state', async () => {
    const user = userEvent.setup();
    const states: object[] = [];
    render(
      <Combobox
        aria-label="Fruit"
        defaultItems={groupedFruit}
        renderOption={(option, state) => {
          states.push(state);
          return (
            <span>
              {option.label}
              {state.isFocused ? ' (focused)' : ''}
            </span>
          );
        }}
      />,
    );
    await user.click(input());
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('option', { name: /^Apple/ })).toHaveTextContent(
      'Apple (focused)',
    );
    expect(Object.keys(states.at(-1) ?? {}).sort()).toEqual([
      'isDisabled',
      'isFocusVisible',
      'isFocused',
      'isHovered',
      'isPressed',
      'isSelected',
    ]);
    expect(screen.getByRole('option', { name: 'Apple (focused)' })).toHaveClass(
      'ui-combobox__option',
    );
    expect(document.querySelector('.ui-combobox__option-label')).toBeNull();
    await user.keyboard('{Enter}');
    expect(input()).toHaveValue('Apple');
  });

  it('UIC-COMBOBOX-4.4 draws its options again with a new renderOption', async () => {
    const user = userEvent.setup();
    const items: ComboboxItem[] = [
      { id: 'apple', label: 'Apple' },
      { id: 'more', label: 'More', options: [{ id: 'fig', label: 'Fig' }] },
    ];
    const combobox = (word: string) => (
      <Combobox
        aria-label="Fruit"
        items={items}
        renderOption={(option) => `${word} ${option.label}`}
      />
    );
    const { rerender } = render(combobox('old'));
    await user.click(screen.getByRole('combobox'));
    await user.keyboard('{ArrowDown}');
    await screen.findByRole('listbox');
    expect(optionTexts()).toEqual(['old Apple', 'old Fig']);
    rerender(combobox('new'));
    expect(optionTexts()).toEqual(['new Apple', 'new Fig']);
  });

  it.each([
    { query: 'lodz', city: 'Łódź' },
    { query: 'strasse', city: 'Hauptstraße', marked: 'straße' },
  ])('UIC-COMBOBOX-4.3 finds and marks $city by $query', async ({ query, city, marked = city }) => {
    const user = userEvent.setup();
    const items = [city, 'Paris'].map((label) => ({ id: label, label }));
    render(<Combobox aria-label="Place" defaultItems={items} highlightMatches />);
    await user.type(screen.getByRole('combobox', { name: 'Place' }), query);
    const option = await screen.findByRole('option', { name: city });
    expect(option.querySelector('mark')).toHaveTextContent(marked);
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });
});
