import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { stubInView } from '../../../test/observers.js';
import type { Key } from '../../core/props.js';
import { SelectField } from './select-field.js';

interface Place {
  id: string;
  name: string;
  children?: Place[];
  hasChildren?: boolean;
}

const places: Place[] = [
  {
    id: 'europe',
    name: 'Europe',
    children: [
      {
        id: 'norway',
        name: 'Norway',
        children: [
          { id: 'oslo', name: 'Oslo' },
          { id: 'bergen', name: 'Bergen' },
        ],
      },
      { id: 'portugal', name: 'Portugal', children: [{ id: 'lisbon', name: 'Lisbon' }] },
    ],
  },
  { id: 'americas', name: 'Americas', children: [{ id: 'peru', name: 'Peru' }] },
];

const getTextValue = (place: Place) => place.name;

function trigger(name: RegExp | string) {
  return screen.getByRole('button', { name });
}

function tree() {
  return screen.getByRole('treegrid', { name: 'Place' });
}

function row(name: string) {
  return within(tree()).getByRole('row', { name });
}

const wide = (length: number): Place[] =>
  Array.from({ length }, (_, index) => ({ id: `place-${index}`, name: `Place ${index}` }));

function Lazy() {
  const [items, setItems] = useState<Place[]>([{ id: 'asia', name: 'Asia', hasChildren: true }]);
  return (
    <SelectField
      mode="tree"
      label="Place"
      items={items}
      getTextValue={getTextValue}
      hasChildItems={(place) => Boolean(place.hasChildren)}
      onLoadChildren={() => {
        setItems([{ id: 'asia', name: 'Asia', children: [{ id: 'nepal', name: 'Nepal' }] }]);
      }}
      defaultValue="nepal"
    />
  );
}

function Controlled() {
  const [value, setValue] = useState<Key | null>('peru');
  return (
    <SelectField
      mode="tree"
      label="Place"
      items={places}
      getTextValue={getTextValue}
      value={value}
      onChange={setValue}
    />
  );
}

const treeUnderParent = (children: Place[]): Place[] => [{ id: 'p', name: 'Parent', children }];

describe('SelectTreeField', () => {
  it('UIC-SELECT-FIELD-10.6 preserves hidden inputs for numeric and text keys when reordered', () => {
    const items = [
      { id: 1, name: 'Numeric' },
      { id: '1', name: 'Textual' },
    ];
    const props = {
      label: 'Kind',
      items,
      getTextValue: (item: (typeof items)[number]) => item.name,
      name: 'kinds',
      selectionMode: 'multiple' as const,
      selectionPropagation: false,
    };
    const { container, rerender } = render(<SelectField mode="tree" {...props} value={[1, '1']} />);
    const [numeric, textual] = container.querySelectorAll('input[type="hidden"][name="kinds"]');
    rerender(<SelectField mode="tree" {...props} value={['1', 1]} />);
    expect([...container.querySelectorAll('input[type="hidden"][name="kinds"]')]).toEqual([
      textual,
      numeric,
    ]);
  });

  it('UIC-SELECT-FIELD-10.3 names the chips from the field label when no label is drawn', () => {
    render(
      <SelectField
        mode="tree"
        label="Place"
        labelLayout="control-only"
        selectionMode="multiple"
        items={places}
        getTextValue={getTextValue}
        defaultValue={['oslo']}
      />,
    );
    expect(screen.getByRole('grid', { name: 'Place selected values' })).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-9.1 UIC-SELECT-FIELD-10.7 renders a field around a framed trigger', () => {
    const { container } = render(
      <SelectField
        mode="tree"
        id="place"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        className="host"
        data-testid="place"
      />,
    );
    const root = container.querySelector('.ui-select-field');
    expect(root).toHaveClass('ui-field', 'host');
    expect(root).toHaveAttribute('data-selection-mode', 'single');
    expect(root).toHaveAttribute('data-value-display', 'label');
    expect(root).toHaveAttribute('data-testid', 'place');
    const button = trigger('Place Select an option');
    expect(button).toHaveClass('ui-select-field__trigger');
    expect(button.parentElement).toHaveClass('ui-select-field__frame');
    expect(container.querySelector('.ui-select-field__value')).toHaveAttribute(
      'data-placeholder',
      'true',
    );
    expectHooksMatchSpec(container, 'SELECT-FIELD', {
      slots: ['frame', 'trigger', 'value', 'chevron'],
      callerAttributes: ['data-testid'],
    });
  });

  it('UIC-SELECT-FIELD-9.2 opens a named dialog with a focused search and a tree open at the value', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        defaultValue="bergen"
        onOpenChange={onOpenChange}
      />,
    );
    await user.click(trigger('Place Bergen'));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    const dialog = screen.getByRole('dialog', { name: 'Place' });
    expect(dialog).toHaveClass('ui-select-field__dialog');
    expect(within(dialog).getByRole('searchbox', { name: 'Filter Place' })).toHaveFocus();
    expect(tree()).toHaveClass('ui-tree', 'ui-select-field__tree');
    expect(tree()).toHaveAttribute('data-variant', 'picker');
    expect(row('Bergen')).toHaveAttribute('aria-selected', 'true');
    expect(row('Norway')).toHaveAttribute('aria-expanded', 'true');
    expect(within(tree()).queryByRole('row', { name: 'Lisbon' })).not.toBeInTheDocument();
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', {
      slots: ['popover', 'dialog', 'search', 'tree'],
    });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger('Place Bergen')).toHaveFocus());
  });

  it('UIC-SELECT-FIELD-9.2 starts every opening with an empty search, open at the value', async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    await user.click(trigger('Place Peru'));
    await user.keyboard('ber');
    await user.click(row('Bergen'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(trigger('Place Bergen'));
    expect(screen.getByRole('searchbox', { name: 'Filter Place' })).toHaveValue('');
    expect(row('Norway')).toHaveAttribute('aria-expanded', 'true');
    expect(row('Bergen')).toHaveAttribute('aria-selected', 'true');
    expect(row('Americas')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-SELECT-FIELD-9.2 follows a controlled open state', () => {
    const { rerender } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        isOpen={false}
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    rerender(
      <SelectField mode="tree" label="Place" items={places} getTextValue={getTextValue} isOpen />,
    );
    expect(screen.getByRole('dialog', { name: 'Place' })).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-9.2 renders a tree over 100 nodes virtualized unless told not to', () => {
    const cases = [
      { items: wide(100), virtualized: undefined, isVirtual: false },
      { items: wide(101), virtualized: undefined, isVirtual: true },
      { items: wide(101), virtualized: false, isVirtual: false },
    ];
    for (const { items, virtualized, isVirtual } of cases) {
      const { unmount } = render(
        <SelectField
          mode="tree"
          label="Place"
          items={items}
          getTextValue={getTextValue}
          virtualized={virtualized}
          isOpen
        />,
      );
      expect(tree().dataset.virtualized !== undefined, `${items.length} nodes`).toBe(isVirtual);
      unmount();
    }
  });

  it('UIC-SELECT-FIELD-9.3 chooses a row by press or keyboard, commits and closes', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    function Controlled() {
      const [value, setValue] = useState<Key | null>(null);
      return (
        <SelectField
          mode="tree"
          label="Place"
          items={places}
          getTextValue={getTextValue}
          value={value}
          onChange={setValue}
          onCommit={onCommit}
          defaultOpen
        />
      );
    }
    render(<Controlled />);
    await user.click(row('Americas'));
    await user.click(row('Peru'));
    expect(onCommit).toHaveBeenLastCalledWith('peru');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(trigger('Place Peru'));
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('peru');
    await user.click(trigger('Place Peru'));
    await user.keyboard('{ArrowDown}{ArrowRight}{ArrowDown}{ArrowRight}{ArrowDown}{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('oslo');
    await waitFor(() => expect(trigger('Place Oslo')).toHaveFocus());
  });

  it('UIC-SELECT-FIELD-9.6 opens a branch on press and chooses only leaves by default', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        onCommit={onCommit}
        defaultOpen
      />,
    );
    await user.click(row('Europe'));
    expect(row('Europe')).toHaveAttribute('aria-expanded', 'true');
    expect(row('Europe')).toHaveAttribute('aria-selected', 'false');
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(row('Europe'));
    expect(row('Europe')).toHaveAttribute('aria-expanded', 'false');
    // Enter and Space open and close a branch from the keyboard as well.
    row('Americas').focus();
    await user.keyboard('{Enter}');
    expect(row('Americas')).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(' ');
    expect(row('Americas')).toHaveAttribute('aria-expanded', 'false');
    expect(onCommit).not.toHaveBeenCalled();
    await user.keyboard('{Enter}{ArrowDown}{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('peru');
  });

  it.each([
    ['single', false],
    ['multiple', true],
  ] as const)(
    'UIC-SELECT-FIELD-9.6 opens a branch on a virtual click in a %s choice and chooses no branch',
    (_mode, isMultiple) => {
      stubInView();
      const onChange = vi.fn();
      const lazy: Place[] = [...places, { id: 'oceania', name: 'Oceania', hasChildren: true }];
      render(
        <SelectField
          mode="tree"
          selectionMode={isMultiple ? 'multiple' : 'single'}
          label="Place"
          items={lazy}
          getTextValue={getTextValue}
          hasChildItems={(place: Place) => Boolean(place.hasChildren)}
          onLoadChildren={() => undefined}
          onChange={onChange}
          defaultOpen
        />,
      );
      // An assistive technology's click comes with no pointer or key before it.
      act(() => row('Europe').click());
      expect(row('Europe')).toHaveAttribute('aria-expanded', 'true');
      act(() => row('Europe').click());
      expect(row('Europe')).toHaveAttribute('aria-expanded', 'false');
      act(() => row('Oceania').click());
      expect(row('Oceania')).toHaveAttribute('aria-expanded', 'true');
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      act(() => row('Americas').click());
      act(() => row('Peru').click());
      expect(onChange).toHaveBeenLastCalledWith(isMultiple ? ['peru'] : 'peru');
    },
  );

  it('UIC-SELECT-FIELD-9.6 opens a closed branch first on a virtual click with selectableBranches', () => {
    const onChange = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        selectableBranches
        onChange={onChange}
        defaultOpen
      />,
    );
    act(() => row('Americas').click());
    expect(row('Americas')).toHaveAttribute('aria-expanded', 'true');
    expect(onChange).not.toHaveBeenCalled();
    act(() => row('Americas').click());
    expect(onChange).toHaveBeenLastCalledWith('americas');
  });

  it('UIC-SELECT-FIELD-9.6 chooses an open branch with selectableBranches', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        selectableBranches
        onCommit={onCommit}
        defaultOpen
      />,
    );
    await user.click(row('Americas'));
    expect(row('Americas')).toHaveAttribute('aria-expanded', 'true');
    expect(onCommit).not.toHaveBeenCalled();
    // The expand button still closes it without choosing.
    const expand = row('Americas').querySelector('[slot="chevron"]');
    if (!(expand instanceof HTMLElement)) throw new Error('no expand button');
    await user.click(expand);
    expect(row('Americas')).toHaveAttribute('aria-expanded', 'false');
    await user.click(row('Americas'));
    await user.click(row('Americas'));
    expect(onCommit).toHaveBeenLastCalledWith('americas');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(trigger('Place Americas'));
    row('Europe').focus();
    await user.keyboard('{Enter}');
    expect(row('Europe')).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith('europe');
  });

  it('UIC-SELECT-FIELD-9.6 chooses a branch’s leaves from its checkbox in a multiple choice', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        selectionMode="multiple"
        onChange={onChange}
        defaultOpen
      />,
    );
    await user.click(row('Europe'));
    expect(row('Europe')).toHaveAttribute('aria-expanded', 'true');
    expect(onChange).not.toHaveBeenCalled();
    await user.click(within(row('Norway')).getByRole('checkbox'));
    expect(onChange).toHaveBeenLastCalledWith(['oslo', 'bergen']);
    expect(row('Norway')).toHaveAttribute('aria-selected', 'true');
    await user.click(row('Portugal'));
    expect(onChange).toHaveBeenCalledTimes(1);
    await user.click(row('Lisbon'));
    expect(onChange).toHaveBeenLastCalledWith(['oslo', 'bergen', 'lisbon']);
    expect(row('Europe')).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Escape}');
    const chips = screen.getByRole('grid', { name: 'Place selected values' });
    expect(
      within(chips)
        .getAllByRole('row')
        .map((chip) => chip.textContent),
    ).toEqual(['Europe']);
    await user.click(within(chips).getByRole('button', { name: 'Remove Europe' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('UIC-SELECT-FIELD-9.4 reads a chosen node as its path', () => {
    const { container } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        defaultValue="oslo"
        valueDisplay="path"
      />,
    );
    expect(container.querySelector('.ui-select-field')).toHaveAttribute(
      'data-value-display',
      'path',
    );
    expect(container.querySelector('.ui-select-field__value')).toHaveTextContent(
      'Europe/Norway/Oslo',
    );
  });

  it('UIC-SELECT-FIELD-9.5 reads an unloaded key as itself', () => {
    const { container } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        defaultValue="quito"
      />,
    );
    const value = container.querySelector('.ui-select-field__value');
    expect(value).toHaveTextContent('quito');
    expect(value).toHaveAttribute('data-missing', 'true');
    expectHooksMatchSpec(container, 'SELECT-FIELD');
  });

  it('UIC-SELECT-FIELD-10.1 filters with ancestors and moves down to the first row', async () => {
    const user = userEvent.setup();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        defaultOpen
      />,
    );
    await user.keyboard('lis');
    expect(
      within(tree())
        .getAllByRole('row')
        .map((node) => node.getAttribute('aria-label') ?? node.textContent),
    ).toEqual(['Europe', 'Portugal', 'Lisbon']);
    await user.keyboard('{ArrowDown}');
    expect(row('Europe')).toHaveFocus();
    await user.click(screen.getByRole('searchbox'));
    await user.keyboard('zzz');
    expect(within(tree()).getByText('No results')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('No results');
  });

  it('UIC-SELECT-FIELD-10.1 leaves a composing Down in the search to the input method', async () => {
    const user = userEvent.setup();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        defaultOpen
      />,
    );
    const search = screen.getByRole('searchbox');
    act(() => search.focus());
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    fireEvent.keyDown(search, { key: 'ArrowDown', isComposing: true });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(search, { key: 'ArrowDown', keyCode: 229 });
    expect(search).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(row('Europe')).toHaveFocus();
  });

  it('UIC-SELECT-FIELD-10.1 leaves a composing Enter and Escape on a row to the input method', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        onChange={onChange}
        defaultOpen
      />,
    );
    await user.keyboard('{ArrowDown}');
    expect(row('Europe')).toHaveFocus();
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(row('Europe'), { key: 'Enter', keyCode: 229 });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    fireEvent.keyDown(row('Europe'), { key: 'Escape', isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(tree()).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-1.3 closes an open popover for good when the field turns disabled', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const props = {
      mode: 'tree',
      label: 'Place',
      items: places,
      getTextValue,
      onOpenChange,
    } as const;
    const { rerender } = render(<SelectField {...props} />);
    await user.click(trigger(/Place/));
    expect(tree()).toBeInTheDocument();
    rerender(<SelectField {...props} isDisabled />);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    rerender(<SelectField {...props} />);
    expect(screen.queryByRole('treegrid')).not.toBeInTheDocument();
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it('UIC-SELECT-FIELD-10.2 settles a chosen branch against children loaded or removed later', () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const props = {
      mode: 'tree' as const,
      label: 'Place',
      selectionMode: 'multiple' as const,
      getTextValue,
      onChange,
      onCommit,
      defaultValue: ['p', 'a'],
    };
    const { rerender } = render(
      <SelectField {...props} items={treeUnderParent([{ id: 'a', name: 'Alpha' }])} />,
    );
    rerender(
      <SelectField
        {...props}
        items={treeUnderParent([
          { id: 'a', name: 'Alpha' },
          { id: 'b', name: 'Blue' },
        ])}
      />,
    );
    expect(onChange).toHaveBeenLastCalledWith(['p', 'a', 'b']);
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Parent/ })).toBeInTheDocument();
    onChange.mockClear();
    // A partial choice under an unchosen branch is left as it is.
    rerender(
      <SelectField
        {...props}
        value={['a', 'gone']}
        items={treeUnderParent([{ id: 'a', name: 'Alpha' }])}
      />,
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-SELECT-FIELD-10.2 UIC-SELECT-FIELD-10.3 chooses several with cascading checkboxes and chips', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        selectionMode="multiple"
        selectableBranches
        defaultValue={['peru']}
        onChange={onChange}
      />,
    );
    expect(container.querySelector('.ui-select-field')).toHaveAttribute(
      'data-selection-mode',
      'multiple',
    );
    await user.click(trigger('Place 1 selected'));
    expect(row('Peru')).toHaveAttribute('aria-selected', 'true');
    expect(row('Americas')).toHaveAttribute('aria-selected', 'false');
    await user.click(within(row('Europe')).getByRole('checkbox'));
    expect(onChange).toHaveBeenLastCalledWith([
      'europe',
      'norway',
      'oslo',
      'bergen',
      'portugal',
      'lisbon',
      'americas',
      'peru',
    ]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    const chips = screen.getByRole('grid', { name: 'Place selected values' });
    expect(chips.closest('.ui-select-field__chips')).not.toBeNull();
    expect(
      within(chips)
        .getAllByRole('row')
        .map((chip) => chip.textContent),
    ).toEqual(['Europe', 'Americas']);
    expect(trigger('Place 2 selected')).toBeInTheDocument();
    await user.click(within(chips).getByRole('button', { name: 'Remove Europe' }));
    expect(onChange).toHaveBeenLastCalledWith(['americas', 'peru']);
    expectHooksMatchSpec(container, 'SELECT-FIELD', { slots: ['chips', 'chip'] });
  });

  it('UIC-SELECT-FIELD-10.2 UIC-SELECT-FIELD-10.3 chooses rows on their own without propagation', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        selectionMode="multiple"
        selectionPropagation={false}
        selectableBranches
        defaultValue={['europe', 'oslo']}
        onChange={onChange}
      />,
    );
    const chips = screen.getByRole('grid', { name: 'Place selected values' });
    expect(
      within(chips)
        .getAllByRole('row')
        .map((chip) => chip.textContent),
    ).toEqual(['Europe', 'Oslo']);
    within(chips).getByRole('row', { name: 'Europe' }).focus();
    await user.keyboard('{Delete}');
    expect(onChange).toHaveBeenLastCalledWith(['oslo']);
    await user.click(trigger('Place 1 selected'));
    await user.click(within(row('Americas')).getByRole('checkbox'));
    expect(onChange).toHaveBeenLastCalledWith(['oslo', 'americas']);
  });

  it('UIC-SELECT-FIELD-10.4 loads a branch lazily and reindexes the grown items', async () => {
    stubInView();
    const user = userEvent.setup();
    const { container } = render(<Lazy />);
    expect(container.querySelector('.ui-select-field__value')).toHaveTextContent('nepal');
    await user.click(trigger('Place nepal'));
    await user.click(within(row('Asia')).getByRole('button'));
    await waitFor(() => expect(row('Nepal')).toBeInTheDocument());
    const value = container.querySelector('.ui-select-field__value');
    expect(value).toHaveTextContent('Nepal');
    expect(value).not.toHaveAttribute('data-missing');
  });

  it('UIC-SELECT-FIELD-9.3 lets a node whose id is empty text satisfy a required field', async () => {
    const user = userEvent.setup();
    const blank: Place[] = [{ id: '', name: 'Unassigned' }, ...places];
    const { container } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={blank}
        getTextValue={getTextValue}
        defaultValue={null}
        isRequired
      />,
    );
    const field = container.querySelector('.ui-field');
    expect(field).toHaveAttribute('data-validation', 'invalid');
    await user.click(trigger(/Place/));
    await user.click(row('Unassigned'));
    expect(trigger(/Unassigned/)).toBeInTheDocument();
    expect(field).toHaveAttribute('data-validation', 'valid');
    expect(field).toHaveAttribute('data-filled', 'true');
  });

  it('UIC-SELECT-FIELD-10.5 clears, stays shut while read-only and disables the trigger', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container, unmount } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        defaultValue="peru"
        isClearable
        onCommit={onCommit}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Clear Place' }));
    expect(onCommit).toHaveBeenLastCalledWith(null);
    expect(trigger('Place Select an option')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Clear Place' })).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'SELECT-FIELD');
    unmount();
    const { unmount: unmountReadOnly } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        selectionMode="multiple"
        defaultValue={['peru']}
        isReadOnly
      />,
    );
    await user.click(trigger(/^Place /));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove Peru' })).not.toBeInTheDocument();
    unmountReadOnly();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        isDisabled
      />,
    );
    expect(trigger(/^Place /)).toBeDisabled();
  });

  it('UIC-SELECT-FIELD-9.1 gives the trigger the field control props', () => {
    const props = {
      mode: 'tree',
      id: 'place',
      label: 'Place',
      description: 'Where to go.',
      items: places,
      getTextValue,
      defaultValue: 'peru',
    } as const;
    const { rerender } = render(<SelectField {...props} />);
    const button = trigger('Place Peru');
    expect(button).toHaveAttribute('id', 'place-control');
    expect(button).toHaveAccessibleDescription('Where to go.');
    rerender(<SelectField {...props} isDisabled />);
    expect(trigger('Place Peru')).toBeDisabled();
  });

  it('UIC-SELECT-FIELD-10.5 reports no opening while read-only', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        isReadOnly
        onOpenChange={onOpenChange}
      />,
    );
    await user.click(trigger(/^Place /));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('UIC-SELECT-FIELD-10.6 submits hidden inputs under its name', () => {
    const { container, unmount } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        name="place"
      />,
    );
    const values = () =>
      [...container.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="place"]')].map(
        (input) => input.value,
      );
    expect(values()).toEqual(['']);
    unmount();
    const { container: multiple } = render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={getTextValue}
        name="places"
        selectionMode="multiple"
        defaultValue={['oslo', 'peru']}
      />,
    );
    expect(
      [...multiple.querySelectorAll<HTMLInputElement>('input[name="places"]')].map(
        (input) => input.value,
      ),
    ).toEqual(['oslo', 'peru']);
  });
  it('UIC-SELECT-FIELD-9.4 reads only the chosen node when showing a label', () => {
    const read = vi.fn(getTextValue);
    render(
      <SelectField
        mode="tree"
        label="Place"
        items={places}
        getTextValue={read}
        value="oslo"
        valueDisplay="label"
      />,
    );
    expect(screen.getByText('Oslo')).toBeInTheDocument();
    expect(read).toHaveBeenCalled();
    expect(read.mock.calls.every(([place]) => place.id === 'oslo')).toBe(true);
  });
});

it('UIC-SELECT-FIELD-9.2 closes only a row menu with Escape, then the popover', async () => {
  const user = userEvent.setup();
  render(<SelectField mode="tree" label="Place" items={places} getTextValue={getTextValue} />);
  await user.click(trigger(/Place/));
  await user.pointer({ keys: '[MouseRight]', target: row('Europe') });
  await screen.findByRole('menu');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  // Focus returns a frame after each overlay leaves.
  await waitFor(() => expect(row('Europe')).toHaveFocus());
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('treegrid')).not.toBeInTheDocument());
  await waitFor(() => expect(trigger(/Place/)).toHaveFocus());
});
