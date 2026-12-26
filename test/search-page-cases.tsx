import { act, render, screen, waitFor } from '@testing-library/react';
import { type UserEvent, userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { expect, it, vi } from 'vitest';
import { recordIntersections } from './observers.js';

interface SearchPage {
  items: Array<{ id: string; label: string }>;
  cursor?: string;
}
type PageLoader = (query: string, signal: AbortSignal, cursor?: string) => Promise<SearchPage>;

/** The labels of the options shown, in order. */
export const optionLabels = () =>
  screen.queryAllByRole('option').map((option) => option.textContent);

/** One page of options named by their labels, followed by the page at `cursor` if given. */
export const searchPage = (labels: string[], cursor?: string): SearchPage => ({
  items: labels.map((label) => ({ id: label, label })),
  cursor,
});

/**
 * The paging every field that searches its options page by page has alike. The tests of each such
 * field call it with the field's own requirement id, written out so `check:specs` finds it.
 */
export function itPagesSearches({
  id,
  renderField,
  open,
  search,
  expectAfterRetry,
}: {
  id: string;
  renderField: (loadItems: PageLoader) => ReactElement;
  /** Brings the user to the field's search text. */
  open: (user: UserEvent) => Promise<void>;
  /** Replaces the search text. */
  search: (user: UserEvent, text: string) => Promise<void> | void;
  /** What else holds for the field once Retry has loaded the page. */
  expectAfterRetry?: () => void;
}) {
  it(`${id} offers no next page after a replacing search fails`, async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    const loadItems = vi.fn<PageLoader>(async (query, _signal, cursor) => {
      if (query === 'blue') throw new Error('offline');
      return cursor === undefined ? searchPage(['alpha first'], 'alpha-page-2') : searchPage([]);
    });
    render(renderField(loadItems));
    await open(user);
    await search(user, 'alpha');
    await waitFor(() => expect(optionLabels()).toEqual(['alpha first']));
    await search(user, 'blue');
    expect((await screen.findAllByText('Search is unavailable.')).length).toBeGreaterThan(0);
    expect(optionLabels()).not.toContain('alpha first');
    act(() => intersections.reachEnd());
    expect(loadItems.mock.calls.map(([query, , cursor]) => [query, cursor])).toEqual([
      ['alpha', undefined],
      ['blue', undefined],
    ]);
  });

  it(`${id} keeps the current search's next page when a replaced page arrives late`, async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    const pending = new Map<string, (result: SearchPage) => void>();
    /** Answers a search once it was asked. */
    const answer = async (request: string, result: SearchPage) => {
      await waitFor(() => expect([...pending.keys()]).toContain(request));
      await act(async () => pending.get(request)?.(result));
    };
    render(
      renderField(
        (query, _signal, cursor) =>
          new Promise((resolve) => {
            pending.set(`${query} ${cursor ?? 'first'}`, resolve);
          }),
      ),
    );
    await open(user);
    await search(user, 'alpha');
    await answer('alpha first', searchPage(['alpha first'], 'a2'));
    // The end of the list is watched once its page is drawn, which can be after the answer settles.
    await waitFor(() => expect(optionLabels()).toEqual(['alpha first']));
    act(() => intersections.reachEnd());
    await search(user, 'blue');
    await answer('blue first', searchPage(['blue first'], 'b2'));
    await waitFor(() => expect(optionLabels()).toEqual(['blue first']));
    act(() => intersections.reachEnd());
    await waitFor(() => expect([...pending.keys()]).toContain('blue b2'));
    await answer('alpha a2', searchPage(['alpha second']));
    await answer('blue b2', searchPage(['blue second']));
    await waitFor(() => expect(optionLabels()).toEqual(['blue first', 'blue second']));
  });

  it(`${id} says a failed next page and asks for it again on Retry`, async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    let isOffline = true;
    const loadItems = vi.fn<PageLoader>(async (_query, _signal, cursor) => {
      if (cursor === undefined) return searchPage(['alpha first'], 'next');
      if (isOffline) throw new Error('offline');
      return searchPage(['alpha second']);
    });
    render(renderField(loadItems));
    await open(user);
    await search(user, 'alpha');
    await waitFor(() => expect(optionLabels()).toEqual(['alpha first']));
    act(() => intersections.reachEnd());
    const notice = await screen.findByText('Search is unavailable.');
    expect(notice.closest('[role="status"]')).toBeInTheDocument();
    expect(optionLabels()).toEqual(['alpha first']);
    isOffline = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(optionLabels()).toEqual(['alpha first', 'alpha second']));
    expect(loadItems).toHaveBeenLastCalledWith('alpha', expect.any(AbortSignal), 'next');
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expectAfterRetry?.();
  });
}
