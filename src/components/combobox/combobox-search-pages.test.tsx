import { act, render, screen, waitFor } from '@testing-library/react';
import { type UserEvent, userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { Combobox, type ComboboxLoader, type ComboboxPage } from './combobox.js';

type Observed = (entries: Array<{ isIntersecting: boolean }>) => void;

function stubObservers(): Observed[] {
  const observers: Observed[] = [];
  vi.stubGlobal('IntersectionObserver', function createObserver(callback: Observed) {
    observers.push(callback);
    return { observe() {}, disconnect() {} };
  });
  return observers;
}

const input = () => elementOf(screen.getByRole('combobox'), 'HTMLInputElement');
const optionLabels = () => screen.queryAllByRole('option').map((option) => option.textContent);
const page = (labels: string[], cursor?: string): ComboboxPage => ({
  items: labels.map((label) => ({ id: label, label })),
  cursor,
});

async function replaceText(user: UserEvent, text: string) {
  input().setSelectionRange(0, input().value.length);
  await user.paste(text);
}

afterEach(() => vi.unstubAllGlobals());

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
  it('UIC-COMBOBOX-5.3 merges overlapping pages at the first positions of typed options and sections', async () => {
    const observers = stubObservers();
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
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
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

  it('UIC-COMBOBOX-5.3 offers no next page after a replacing search fails', async () => {
    const observers = stubObservers();
    const user = userEvent.setup();
    const loadItems = vi.fn<ComboboxLoader>(async (query, _signal, cursor) => {
      if (query === 'blue') throw new Error('offline');
      return cursor === undefined ? page(['alpha first'], 'alpha-page-2') : page([]);
    });
    render(<Combobox aria-label="Word" loadItems={loadItems} searchDelay={0} />);
    await user.click(input());
    await replaceText(user, 'alpha');
    await waitFor(() => expect(optionLabels()).toEqual(['alpha first']));
    await replaceText(user, 'blue');
    expect(await screen.findByText('Search is unavailable.')).toBeInTheDocument();
    expect(optionLabels()).not.toContain('alpha first');
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
    expect(loadItems.mock.calls.map(([query, , cursor]) => [query, cursor])).toEqual([
      ['alpha', undefined],
      ['blue', undefined],
    ]);
  });

  it("UIC-COMBOBOX-5.3 keeps the current search's next page when a replaced page arrives late", async () => {
    const observers = stubObservers();
    const user = userEvent.setup();
    const pending = new Map<string, (result: ComboboxPage) => void>();
    const loadItems = vi.fn<ComboboxLoader>(
      (query, _signal, cursor) =>
        new Promise((resolve) => {
          pending.set(`${query} ${cursor ?? 'first'}`, resolve);
        }),
    );
    render(<Combobox aria-label="Word" loadItems={loadItems} searchDelay={0} />);
    await user.click(input());
    await replaceText(user, 'alpha');
    await act(async () => pending.get('alpha first')?.(page(['alpha first'], 'a2')));
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
    await replaceText(user, 'blue');
    await waitFor(() => expect(pending.has('blue first')).toBe(true));
    await act(async () => pending.get('blue first')?.(page(['blue first'], 'b2')));
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
    await waitFor(() => expect(pending.has('blue b2')).toBe(true));
    await act(async () => pending.get('alpha a2')?.(page(['alpha second'])));
    await act(async () => pending.get('blue b2')?.(page(['blue second'])));
    expect(optionLabels()).toEqual(['blue first', 'blue second']);
  });

  it('UIC-COMBOBOX-5.3 searches a new search key from its first page, never with the old cursor', async () => {
    const observers = stubObservers();
    const user = userEvent.setup();
    const first = vi.fn<ComboboxLoader>(async () => page(['from first'], 'first-next'));
    const second = vi.fn<ComboboxLoader>(async (_query, _signal, cursor) =>
      cursor === undefined ? page(['from second'], 'second-next') : page(['second more']),
    );
    const { rerender } = render(
      <Combobox aria-label="Word" loadItems={first} searchKey="first" searchDelay={0} />,
    );
    await user.click(input());
    await replaceText(user, 'from');
    await waitFor(() => expect(optionLabels()).toEqual(['from first']));
    rerender(<Combobox aria-label="Word" loadItems={second} searchKey="second" searchDelay={0} />);
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
    await waitFor(() => expect(optionLabels()).toEqual(['from second']));
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
    await waitFor(() => expect(optionLabels()).toEqual(['from second', 'second more']));
    expect(first.mock.calls.every(([, , cursor]) => cursor === undefined)).toBe(true);
    expect(second.mock.calls.map(([query, , cursor]) => [query, cursor])).toEqual([
      ['from', undefined],
      ['from', 'second-next'],
    ]);
  });

  it('UIC-COMBOBOX-5.3 says a failed next page and asks for it again on Retry', async () => {
    const observers = stubObservers();
    const user = userEvent.setup();
    let isOffline = true;
    const loadPages = vi.fn<ComboboxLoader>(async (_query, _signal, cursor) => {
      if (cursor === undefined) return page(['First'], 'second');
      if (isOffline) throw new Error('offline');
      return page(['Second']);
    });
    render(<Combobox aria-label="Word" defaultOpen minSearchLength={0} loadItems={loadPages} />);
    expect(await screen.findByRole('option', { name: 'First' })).toBeInTheDocument();
    act(() => observers.at(-1)?.([{ isIntersecting: true }]));
    expect(await screen.findByRole('status')).toHaveTextContent('Search is unavailable.');
    expect(optionLabels()).toEqual(['First']);
    isOffline = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(optionLabels()).toEqual(['First', 'Second']));
    expect(loadPages).toHaveBeenLastCalledWith('', expect.any(AbortSignal), 'second');
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(input()).toHaveFocus();
  });
});
