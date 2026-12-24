import { act, render, screen, waitFor } from '@testing-library/react';
import { type UserEvent, userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { recordIntersections } from '../../../test/observers.js';
import { itPagesSearches, optionLabels, searchPage } from '../../../test/search-page-cases.js';
import { Combobox, type ComboboxLoader } from './combobox.js';

const input = () => elementOf(screen.getByRole('combobox'), 'HTMLInputElement');
async function replaceText(user: UserEvent, text: string) {
  input().setSelectionRange(0, input().value.length);
  await user.paste(text);
}

const loadItems: ComboboxLoader = async (_query, _signal, cursor) =>
  cursor === undefined
    ? {
        items: [
          { id: 1, label: 'Numeric one' },
          { id: '1', label: 'Section', options: [{ id: '1', label: 'Text one' }] },
        ],
        cursor: 'next',
      }
    : {
        items: [
          {
            id: '1',
            label: 'Latest section',
            options: [
              { id: '1', label: 'Updated text one' },
              { id: 1, label: 'Updated numeric one' },
              { id: 2, label: 'Numeric two' },
            ],
          },
          { id: '2', label: 'Text two' },
        ],
      };

describe('Combobox pages of replaced searches', () => {
  itPagesSearches({
    id: 'UIC-COMBOBOX-5.3',
    renderField: (loadItems) => (
      <Combobox aria-label="Word" loadItems={loadItems} searchDelay={0} />
    ),
    open: (user) => user.click(input()),
    search: replaceText,
    expectAfterRetry: () => expect(input()).toHaveFocus(),
  });

  it('UIC-COMBOBOX-5.3 merges overlapping pages at the first positions of typed options and sections', async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Combobox
        aria-label="Word"
        defaultOpen
        minSearchLength={0}
        loadItems={loadItems}
        onChange={onChange}
      />,
    );
    expect(await screen.findByRole('option', { name: 'Text one' })).toBeInTheDocument();
    act(() => intersections.reachEnd());
    await waitFor(() =>
      expect(optionLabels()).toEqual([
        'Updated numeric one',
        'Updated text one',
        'Numeric two',
        'Text two',
      ]),
    );
    expect(screen.getByRole('group', { name: 'Latest section' })).toHaveTextContent(
      'Updated text oneNumeric two',
    );
    await user.click(screen.getByRole('option', { name: 'Updated text one' }));
    expect(onChange).toHaveBeenCalledWith('1', { reason: 'select' });
  });

  it('UIC-COMBOBOX-5.3 searches a new search key from its first page, never with the old cursor', async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    const first = vi.fn<ComboboxLoader>(async () => searchPage(['from first'], 'first-next'));
    const second = vi.fn<ComboboxLoader>(async (_query, _signal, cursor) =>
      cursor === undefined
        ? searchPage(['from second'], 'second-next')
        : searchPage(['second more']),
    );
    const { rerender } = render(
      <Combobox aria-label="Word" loadItems={first} searchKey="first" searchDelay={0} />,
    );
    await user.click(input());
    await replaceText(user, 'from');
    await waitFor(() => expect(optionLabels()).toEqual(['from first']));
    rerender(<Combobox aria-label="Word" loadItems={second} searchKey="second" searchDelay={0} />);
    act(() => intersections.reachEnd());
    await waitFor(() => expect(optionLabels()).toEqual(['from second']));
    act(() => intersections.reachEnd());
    await waitFor(() => expect(optionLabels()).toEqual(['from second', 'second more']));
    expect(first.mock.calls.every(([, , cursor]) => cursor === undefined)).toBe(true);
    expect(second.mock.calls.map(([query, , cursor]) => [query, cursor])).toEqual([
      ['from', undefined],
      ['from', 'second-next'],
    ]);
  });
});
