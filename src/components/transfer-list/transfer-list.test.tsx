import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type FormEvent, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { countCommits, expectNotDrawn } from '../../../test/render-counts.js';
import { StarGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Announcer } from '../announcer/announcer.js';
import { TransferList, type TransferListItem } from './transfer-list.js';

const cities: TransferListItem[] = [
  { id: 'lisbon', label: 'Lisbon', description: 'Portugal' },
  { id: 'oslo', label: 'Oslo', icon: StarGlyph },
  { id: 'quito', label: 'Quito' },
  { id: 'lima', label: 'Lima' },
  { id: 'malmo', label: 'Malmö' },
];

function side(name: 'Available' | 'Chosen' | string) {
  return screen.getByRole('grid', { name });
}

function rows(name: string) {
  return [...side(name).querySelectorAll('.ui-list-view-item')].map(
    (row) => row.querySelector('.ui-list-row-content__title')?.textContent,
  );
}

function Controlled({ onChange }: { onChange?: (value: Key[]) => void }) {
  const [value, setValue] = useState<Key[]>(['quito']);
  return (
    <TransferList
      aria-label="Cities"
      items={cities}
      value={value}
      onChange={(next) => {
        onChange?.(next);
        setValue(next);
      }}
      allowsReordering
    />
  );
}

const row = (name: string) => within(side('Available')).getByRole('row', { name });

describe('TransferList', () => {
  it(
    'UIC-LIST-ROW-3.6 keeps focus on the next item when a move leaves 100 of 101 items',
    { timeout: 20_000 },
    async () => {
      const user = userEvent.setup();
      const items = Array.from({ length: 101 }, (_, index) => ({
        id: `item-${index + 1}`,
        label: `Item ${index + 1}`,
      }));
      render(<TransferList aria-label="Items" items={items} />);
      act(() => row('Item 6').focus());
      await user.keyboard('{Enter}');
      await waitFor(() => expect(rows('Chosen')).toEqual(['Item 6']));
      await waitFor(() => expect(row('Item 7')).toHaveFocus());
    },
  );

  it('UIC-TRANSFER-LIST-2.5 keeps iterator-disabled items in place after the options change', async () => {
    const user = userEvent.setup();
    const disabledKeys = ['quito'].values();
    const { rerender } = render(
      <TransferList aria-label="Cities" items={cities} disabledKeys={disabledKeys} />,
    );
    rerender(<TransferList aria-label="Cities" items={[...cities]} disabledKeys={disabledKeys} />);
    await user.click(screen.getByRole('button', { name: 'Move all to Chosen' }));
    expect(rows('Available')).toEqual(['Quito']);
  });

  it('UIC-TRANSFER-LIST-2.1 UIC-TRANSFER-LIST-2.3 transfers numeric and textual keys independently through its row collections', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <TransferList
        aria-label="Keys"
        items={[
          { id: 1, label: 'Numeric item' },
          { id: '1', label: 'Text item' },
        ]}
        defaultValue={[1]}
        onChange={onChange}
      />,
    );
    await user.click(within(side('Available')).getByRole('row', { name: 'Text item' }));
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith([1, '1']);
    expect(rows('Chosen')).toEqual(['Numeric item', 'Text item']);
    await user.click(screen.getByRole('button', { name: 'Move selected to Available' }));
    expect(onChange).toHaveBeenLastCalledWith([1]);
    expect(rows('Chosen')).toEqual(['Numeric item']);
    expect(rows('Available')).toEqual(['Text item']);
  });
  it('UIC-TRANSFER-LIST-1.1 UIC-TRANSFER-LIST-2.6 renders two named sides with filters, counts and move buttons', () => {
    const { container } = render(
      <TransferList
        aria-label="Cities"
        items={cities}
        defaultValue={['oslo']}
        className="host"
        data-testid="cities"
        id="cities"
      />,
    );
    const root = screen.getByRole('group', { name: 'Cities' });
    expect(root).toHaveClass('ui-transfer-list', 'host');
    expect(root).toHaveAttribute('data-testid', 'cities');
    expect(root).toHaveAttribute('id', 'cities');
    expect(container.querySelectorAll('.ui-transfer-list__pane')).toHaveLength(2);
    expect(side('Available')).toHaveClass('ui-transfer-list__list');
    expect(screen.getByRole('searchbox', { name: 'Filter Available' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Filter Chosen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move selected to Chosen' })).toHaveAttribute(
      'data-scope',
      'selected',
    );
    expect(screen.getByRole('button', { name: 'Move all to Chosen' })).toHaveAttribute(
      'data-target',
      'chosen',
    );
    expect(screen.getByRole('button', { name: 'Move all to Available' })).toHaveAttribute(
      'data-target',
      'available',
    );
    expect(within(side('Available')).getByRole('row', { name: 'Lisbon' })).toHaveTextContent(
      'Portugal',
    );
    expectHooksMatchSpec(container, 'TRANSFER-LIST', {
      slots: ['pane', 'header', 'title', 'count', 'search', 'list', 'actions', 'move'],
      callerAttributes: ['data-testid'],
    });
  });

  it('UIC-TRANSFER-LIST-1.1 takes titles of its own', () => {
    render(
      <TransferList
        aria-label="Cities"
        items={cities}
        availableLabel="Places"
        chosenLabel="Trip"
      />,
    );
    expect(side('Places')).toBeInTheDocument();
    expect(side('Trip')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move selected to Trip' })).toBeInTheDocument();
  });

  it('UIC-TRANSFER-LIST-1.2 lists available items in items order and chosen ones in value order', () => {
    const { rerender } = render(
      <TransferList aria-label="Cities" items={cities} value={['lima', 'lisbon', 'gone']} />,
    );
    expect(rows('Available')).toEqual(['Oslo', 'Quito', 'Malmö']);
    expect(rows('Chosen')).toEqual(['Lima', 'Lisbon']);
    rerender(<TransferList aria-label="Cities" items={cities} value={['quito']} />);
    expect(rows('Chosen')).toEqual(['Quito']);
  });

  it('UIC-TRANSFER-LIST-1.3 UIC-TRANSFER-LIST-2.1 counts each side and its selection', async () => {
    const user = userEvent.setup();
    const { container } = render(<TransferList aria-label="Cities" items={cities} />);
    const count = () => container.querySelector('[data-side="available"] .ui-transfer-list__count');
    expect(count()).toHaveTextContent('5 items');
    await user.click(within(side('Available')).getByRole('row', { name: 'Oslo' }));
    expect(count()).toHaveTextContent('5 items, 1 selected');
    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(count()).toHaveTextContent('5 items, 3 selected');
    await user.keyboard('{Control>}a{/Control}');
    expect(count()).toHaveTextContent('5 items, 5 selected');
  });

  it.each([false, true])(
    'UIC-TRANSFER-LIST-2.1 keeps a filtered select-all fixed when the query clears (virtualized=%s)',
    async (virtualized) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <TransferList
          aria-label="Plants"
          items={[
            { id: 1, label: 'Alder' },
            { id: '1', label: 'Almond' },
            { id: 2, label: 'Algae' },
            { id: 3, label: 'Birch' },
          ]}
          disabledKeys={[2]}
          onChange={onChange}
          virtualized={virtualized}
        />,
      );
      const filter = screen.getByRole('searchbox', { name: 'Filter Available' });
      await user.type(filter, 'al');
      await user.click(row('Alder'));
      await user.keyboard('{Control>}a{/Control}');
      expect(row('Almond')).toHaveAttribute('aria-selected', 'true');
      expect(row('Algae')).toHaveAttribute('aria-disabled', 'true');

      await user.clear(filter);
      expect(row('Birch')).toHaveAttribute('aria-selected', 'false');
      await user.click(screen.getByRole('button', { name: 'Move selected to Chosen' }));
      expect(onChange).toHaveBeenCalledExactlyOnceWith([1, '1']);
      expect(rows('Available')).toEqual(['Algae', 'Birch']);
    },
  );

  it("UIC-TRANSFER-LIST-1.3 describes each side's list by its count", async () => {
    render(<TransferList aria-label="Cities" items={cities} defaultValue={['oslo']} />);
    // The test window has touch events, so React Aria adds its long-press hint after the count.
    await waitFor(() => expect(side('Available')).toHaveAccessibleDescription(/^4 items\b/));
    expect(side('Chosen')).toHaveAccessibleDescription(/^1 item\b/);
  });

  it("UIC-TRANSFER-LIST-2.1 redraws no row of one side when the other side's selection changes", async () => {
    const user = userEvent.setup();
    let iconReads = 0;
    const counted = {
      id: 'counted',
      label: 'Counted',
      get icon() {
        iconReads += 1;
        return StarGlyph;
      },
    };
    render(
      <TransferList aria-label="Cities" items={[counted, ...cities]} defaultValue={['lima']} />,
    );
    const before = iconReads;
    await user.click(within(side('Chosen')).getByRole('row', { name: 'Lima' }));
    expect(within(side('Chosen')).getByRole('row', { name: 'Lima' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(iconReads).toBe(before);
  });

  it('UIC-TRANSFER-LIST-1.4 filters each side, ignoring case and accents', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TransferList aria-label="Cities" items={cities} defaultValue={['oslo']} />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Filter Available' }), 'MALMO');
    expect(rows('Available')).toEqual(['Malmö']);
    await user.type(screen.getByRole('searchbox', { name: 'Filter Chosen' }), 'paris');
    expect(
      container.querySelector('[data-side="chosen"] .ui-transfer-list__empty'),
    ).toHaveTextContent('No results');
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toEqual([
      '',
      'No results',
    ]);
    expect(screen.getByRole('button', { name: 'Move all to Available' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.clear(screen.getByRole('searchbox', { name: 'Filter Chosen' }));
    expect(container.querySelector('[data-side="chosen"] .ui-transfer-list__empty')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Move all to Available' }));
    expect(rows('Chosen')).toEqual([]);
    expect(
      container.querySelector('[data-side="chosen"] .ui-transfer-list__empty'),
    ).toHaveTextContent('No items');
    expectHooksMatchSpec(container, 'TRANSFER-LIST', { slots: ['empty'] });
  });

  it('UIC-TRANSFER-LIST-2.7 announces how many items each move took and where', async () => {
    const user = userEvent.setup();
    render(
      <Announcer>
        <TransferList aria-label="Cities" items={cities} />
      </Announcer>,
    );
    const status = htmlElement(document.querySelector('.ui-announcer__polite'));
    await user.click(row('Lisbon'));
    await user.click(screen.getByRole('button', { name: 'Move selected to Chosen' }));
    expect(status).toHaveTextContent('1 item moved to Chosen');
    await user.click(screen.getByRole('button', { name: 'Move all to Chosen' }));
    expect(status).toHaveTextContent('4 items moved to Chosen');
    await user.dblClick(within(side('Chosen')).getByRole('row', { name: 'Oslo' }));
    expect(status).toHaveTextContent('1 item moved to Available');
  });

  it('UIC-TRANSFER-LIST-2.2 keeps focus on a move button its own press disables', async () => {
    const user = userEvent.setup();
    render(<TransferList aria-label="Cities" items={cities.slice(0, 1)} />);
    const moveAll = screen.getByRole('button', { name: 'Move all to Chosen' });
    moveAll.focus();
    await user.keyboard('{Enter}');
    expect(rows('Chosen')).toEqual(['Lisbon']);
    expect(moveAll).toHaveFocus();
    expect(moveAll).toBeEnabled();
    expect(moveAll).toHaveAttribute('aria-disabled', 'true');
  });

  it('UIC-TRANSFER-LIST-2.5 natively disables every move button of a disabled list', () => {
    render(<TransferList aria-label="Cities" items={cities} isDisabled />);
    expect(screen.getByRole('button', { name: 'Move all to Chosen' })).toBeDisabled();
  });

  it('UIC-TRANSFER-LIST-2.2 moves the selection or every shown item, which becomes the new selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    const forward = screen.getByRole('button', { name: 'Move selected to Chosen' });
    expect(forward).toHaveAttribute('aria-disabled', 'true');
    await user.click(within(side('Available')).getByRole('row', { name: 'Lima' }));
    await user.keyboard('{Control>}');
    await user.click(within(side('Available')).getByRole('row', { name: 'Lisbon' }));
    await user.keyboard('{/Control}');
    await user.click(forward);
    expect(onChange).toHaveBeenLastCalledWith(['quito', 'lisbon', 'lima']);
    expect(rows('Chosen')).toEqual(['Quito', 'Lisbon', 'Lima']);
    expect(within(side('Chosen')).getByRole('row', { name: 'Lima' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(within(side('Chosen')).getByRole('row', { name: 'Quito' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    await user.click(screen.getByRole('button', { name: 'Move selected to Available' }));
    expect(rows('Chosen')).toEqual(['Quito']);
    expect(rows('Available')).toEqual(['Lisbon', 'Oslo', 'Lima', 'Malmö']);
    await user.type(screen.getByRole('searchbox', { name: 'Filter Available' }), 'l');
    await user.click(screen.getByRole('button', { name: 'Move all to Chosen' }));
    expect(onChange).toHaveBeenLastCalledWith(['quito', 'lisbon', 'oslo', 'lima', 'malmo']);
    expect(screen.getByRole('button', { name: 'Move all to Chosen' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('UIC-TRANSFER-LIST-1.4 matches every normalized term on either side independently', async () => {
    const user = userEvent.setup();
    render(
      <TransferList
        aria-label="Places"
        items={[
          { id: 'old', label: 'Malmö / Old-town' },
          { id: 'new', label: 'Malmö New town' },
          { id: 'other', label: 'Oslo Old town' },
        ]}
        defaultValue={['new']}
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Filter Available' }), 'MALMO_OLD');
    await user.type(screen.getByRole('searchbox', { name: 'Filter Chosen' }), 'town-malmo');
    expect(rows('Available')).toEqual(['Malmö / Old-town']);
    expect(rows('Chosen')).toEqual(['Malmö New town']);
  });

  it('UIC-TRANSFER-LIST-2.3 moves a row on double click and with Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TransferList aria-label="Cities" items={cities} onChange={onChange} />);
    await user.dblClick(within(side('Available')).getByRole('row', { name: 'Oslo' }));
    expect(onChange).toHaveBeenLastCalledWith(['oslo']);
    await user.click(within(side('Available')).getByRole('row', { name: 'Lisbon' }));
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(['oslo', 'lisbon', 'quito']);
    await user.click(within(side('Chosen')).getByRole('row', { name: 'Oslo' }));
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(['lisbon', 'quito']);
  });

  it('UIC-TRANSFER-LIST-2.4 steps over the rows the chosen side shows while it filters', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <TransferList
        aria-label="Cities"
        items={cities}
        defaultValue={['lisbon', 'oslo', 'lima']}
        onChange={onChange}
        allowsReordering
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Filter Chosen' }), 'li');
    expect(rows('Chosen')).toEqual(['Lisbon', 'Lima']);
    await user.click(within(side('Chosen')).getByRole('row', { name: 'Lima' }));
    await user.click(screen.getByRole('button', { name: 'Move up' }));
    expect(onChange).toHaveBeenLastCalledWith(['lima', 'oslo', 'lisbon']);
    expect(rows('Chosen')).toEqual(['Lima', 'Lisbon']);
    expect(screen.getByRole('button', { name: 'Move up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('UIC-TRANSFER-LIST-2.4 reorders the chosen side with move up and move down', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TransferList
        aria-label="Cities"
        items={cities}
        defaultValue={['lisbon', 'oslo', 'quito']}
        allowsReordering
      />,
    );
    expect(container.querySelector('.ui-transfer-list')).toHaveAttribute('data-reordering', 'true');
    const up = screen.getByRole('button', { name: 'Move up' });
    const down = screen.getByRole('button', { name: 'Move down' });
    expect(up).toHaveAttribute('aria-disabled', 'true');
    await user.click(within(side('Chosen')).getByRole('row', { name: 'Quito' }));
    expect(down).toHaveAttribute('aria-disabled', 'true');
    await user.click(up);
    expect(rows('Chosen')).toEqual(['Lisbon', 'Quito', 'Oslo']);
    await user.click(up);
    expect(rows('Chosen')).toEqual(['Quito', 'Lisbon', 'Oslo']);
    expect(up).toHaveAttribute('aria-disabled', 'true');
    await user.click(down);
    expect(rows('Chosen')).toEqual(['Lisbon', 'Quito', 'Oslo']);
    expect(within(side('Chosen')).getAllByRole('button', { name: /drag/i }).length).toBeGreaterThan(
      0,
    );
    expectHooksMatchSpec(container, 'TRANSFER-LIST', { slots: ['reorder'] });
  });

  it('UIC-TRANSFER-LIST-2.5 never selects or moves disabled items, and locks a disabled list', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container, rerender } = render(
      <TransferList
        aria-label="Cities"
        items={cities}
        disabledKeys={['oslo']}
        onChange={onChange}
      />,
    );
    expect(within(side('Available')).getByRole('row', { name: 'Oslo' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.dblClick(within(side('Available')).getByRole('row', { name: 'Oslo' }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Move all to Chosen' }));
    expect(onChange).toHaveBeenLastCalledWith(['lisbon', 'quito', 'lima', 'malmo']);
    rerender(
      <TransferList aria-label="Cities" items={cities} isDisabled defaultValue={['lima']} />,
    );
    expect(container.querySelector('.ui-transfer-list')).toHaveAttribute('data-disabled', 'true');
    for (const button of screen.getAllByRole('button', { name: /^Move/ }))
      expect(button).toBeDisabled();
    expect(screen.getByRole('searchbox', { name: 'Filter Available' })).toBeDisabled();
    expectHooksMatchSpec(container, 'TRANSFER-LIST');
  });

  // Laying out two virtual lists in jsdom is slow on a busy machine.
  it(
    'UIC-TRANSFER-LIST-1.5 renders bounded rows per side and moves every shown item',
    { timeout: 15_000 },
    async () => {
      const user = userEvent.setup();
      const sizes = { clientWidth: 300, clientHeight: 200 };
      for (const [name, value] of Object.entries(sizes)) {
        Object.defineProperty(HTMLElement.prototype, name, {
          configurable: true,
          get: () => value,
        });
      }
      const many = Array.from({ length: 2000 }, (_, index) => ({
        id: index,
        label: `Item ${index}`,
      }));
      const onChange = vi.fn<(value: Key[]) => void>();
      try {
        const { container } = render(
          <TransferList
            aria-label="Many"
            items={many}
            defaultValue={[1999]}
            onChange={onChange}
            virtualized
            rowHeight={40}
          />,
        );
        expect(container.firstElementChild).toHaveAttribute('data-virtualized', 'true');
        const shown = within(side('Available')).getAllByRole('row');
        expect(shown.length).toBeLessThan(40);
        await waitFor(() =>
          expect(side('Available')).toHaveAccessibleDescription(/^1,999 items\b/),
        );
        await user.click(screen.getByRole('button', { name: 'Move all to Chosen' }));
        const value = requireDefined(onChange.mock.lastCall)[0];
        expect(value).toHaveLength(2000);
        expect(value.slice(0, 2)).toEqual([1999, 0]);
        expect(side('Chosen')).toHaveAccessibleDescription(/^2,000 items, 1,999 selected\b/);
        expect(within(side('Chosen')).getAllByRole('row').length).toBeLessThan(40);
      } finally {
        for (const name of Object.keys(sizes)) Reflect.deleteProperty(HTMLElement.prototype, name);
      }
    },
  );

  it('UIC-TRANSFER-LIST-1.5 virtualizes a side of more than 100 items by itself', () => {
    stubElementSize(300, 200);
    const many = Array.from({ length: 150 }, (_, index) => ({ id: index, label: `Item ${index}` }));
    const view = (virtualized?: boolean) => (
      <TransferList
        aria-label="Many"
        items={many}
        defaultValue={[0, 1]}
        rowHeight={40}
        virtualized={virtualized}
      />
    );
    const { container, rerender } = render(view());
    expect(container.firstElementChild).toHaveAttribute('data-virtualized', 'true');
    expect(within(side('Available')).getAllByRole('row').length).toBeLessThan(40);
    expect(within(side('Chosen')).getAllByRole('row')).toHaveLength(2);
    rerender(view(false));
    expect(container.firstElementChild).not.toHaveAttribute('data-virtualized');
    expect(within(side('Available')).getAllByRole('row')).toHaveLength(148);
  });

  it('UIC-TRANSFER-LIST-1.5 measures the rows of a side that virtualizes by itself, as a list view does', () => {
    stubElementSize(300, 200);
    const many = Array.from({ length: 101 }, (_, index) => ({ id: index, label: `Item ${index}` }));
    render(<TransferList aria-label="Many" items={many} defaultValue={[]} />);
    const list = htmlElement(side('Available').closest('.ui-list-view'));
    expect(list).toHaveAttribute('data-virtualized', 'true');
    expect(list).toHaveAttribute('data-measured-rows', 'true');
  });

  it('UIC-TRANSFER-LIST-1.5 leaves the other side alone while one side filters', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 50 }, (_, index) => ({ id: index, label: `Item ${index}` }));
    render(<TransferList aria-label="Many" items={many} defaultValue={[]} />);
    const filter = screen.getByRole('searchbox', { name: 'Filter Chosen' });
    await user.click(filter);
    const typed = await countCommits(() => user.keyboard('x'));
    expect(typed.drawn['TransferPane']).toBe(1);
    expectNotDrawn(typed, 'ListViewItem');
    expect(filter).toHaveValue('x');
  });

  it('UIC-TRANSFER-LIST-1.5 leaves the chosen side alone while the available side filters, with reordering on', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 50 }, (_, index) => ({ id: index, label: `Item ${index}` }));
    render(<TransferList aria-label="Many" items={many} defaultValue={[1, 2]} allowsReordering />);
    const filter = screen.getByRole('searchbox', { name: 'Filter Available' });
    await user.click(filter);
    const typed = await countCommits(() => user.keyboard('x'));
    expect(typed.drawn['TransferPane']).toBe(1);
    expect(filter).toHaveValue('x');
  });

  it('UIC-TRANSFER-LIST-1.2 shows a repeated id once and reports the value without it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TransferList items={cities} value={['oslo', 'oslo', 'lima']} onChange={onChange} />);
    expect(rows('Chosen')).toEqual(['Oslo', 'Lima']);
    await user.dblClick(within(side('Available')).getByRole('row', { name: 'Quito' }));
    expect(onChange).toHaveBeenLastCalledWith(['oslo', 'lima', 'quito']);
  });

  it('UIC-TRANSFER-LIST-1.4 keeps Enter in a filter box from submitting the form around it', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form aria-label="Trip" onSubmit={onSubmit}>
        <TransferList aria-label="Cities" items={cities} />
        <button type="submit">Send</button>
      </form>,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Filter Available' }), 'li{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(rows('Available')).toEqual(['Lisbon', 'Lima']);
  });
});
