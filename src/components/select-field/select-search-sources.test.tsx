import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SelectField, type SelectFieldLoader } from './select-field.js';

type Observed = (entries: Array<{ isIntersecting: boolean }>) => void;
type Page = Awaited<ReturnType<SelectFieldLoader>>;

function stubObservers(): Observed[] {
  const observers: Observed[] = [];
  vi.stubGlobal('IntersectionObserver', function createObserver(callback: Observed) {
    observers.push(callback);
    return { observe() {}, disconnect() {} };
  });
  return observers;
}

const optionLabels = () => screen.queryAllByRole('option').map((option) => option.textContent);
const options = (labels: string[]) => labels.map((label) => ({ id: label, label }));
const reachEnd = (observers: Observed[]) =>
  act(() => observers.at(-1)?.([{ isIntersecting: true }]));

/** A loader whose calls the test settles by `<name> <cursor or first>`. */
function pendingLoader(name: string, pending: Map<string, (page: Page) => void>) {
  return vi.fn<SelectFieldLoader>(
    (_query, _signal, cursor) =>
      new Promise((resolve) => {
        pending.set(`${name} ${cursor ?? 'first'}`, resolve);
      }),
  );
}

const wordsField = (load: SelectFieldLoader | undefined, searchKey?: string) => (
  <SelectField
    label="Words"
    options={[]}
    loadItems={load}
    searchKey={searchKey}
    minSearchLength={0}
    searchDelay={0}
  />
);

function renderField(loadItems: SelectFieldLoader | undefined) {
  const view = render(wordsField(loadItems));
  return {
    replace: (next: SelectFieldLoader | undefined, searchKey?: string) =>
      view.rerender(wordsField(next, searchKey)),
  };
}

async function open() {
  await userEvent.setup().click(screen.getByRole('button', { name: /Words$/ }));
}

afterEach(() => vi.unstubAllGlobals());

describe('SelectField searches of a new source', () => {
  it('UIC-SELECT-FIELD-5.4 searches a new search key from its first page, never with the old cursor', async () => {
    const observers = stubObservers();
    const first = vi.fn<SelectFieldLoader>(async () => ({
      items: options(['from first']),
      cursor: 'first-next',
    }));
    const second = vi.fn<SelectFieldLoader>(async (_query, _signal, cursor) =>
      cursor === undefined
        ? { items: options(['from second']), cursor: 'second-next' }
        : { items: options(['second more']) },
    );
    const { replace } = renderField(first);
    await open();
    await waitFor(() => expect(optionLabels()).toEqual(['from first']));
    replace(second, 'second');
    reachEnd(observers);
    await waitFor(() => expect(optionLabels()).toEqual(['from second']));
    reachEnd(observers);
    await waitFor(() => expect(optionLabels()).toEqual(['from second', 'second more']));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second.mock.calls.map(([query, , cursor]) => [query, cursor])).toEqual([
      ['', undefined],
      ['', 'second-next'],
    ]);
  });

  it('UIC-SELECT-FIELD-5.4 drops first and next pages of the old source that arrive late', async () => {
    const observers = stubObservers();
    const pending = new Map<string, (page: Page) => void>();
    const first = pendingLoader('first', pending);
    const second = pendingLoader('second', pending);
    const { replace } = renderField(first);
    await open();
    await act(async () =>
      pending.get('first first')?.({ items: options(['first one']), cursor: 'f2' }),
    );
    reachEnd(observers);
    expect(pending.has('first f2')).toBe(true);
    replace(second, 'second');
    await waitFor(() => expect(pending.has('second first')).toBe(true));
    await act(async () => pending.get('first f2')?.({ items: options(['first two']) }));
    expect(optionLabels()).toEqual(['first one']);
    await act(async () => pending.get('second first')?.({ items: options(['second one']) }));
    expect(optionLabels()).toEqual(['second one']);
  });

  it('UIC-SELECT-FIELD-5.4 drops a first page still loading when the search key changes', async () => {
    stubObservers();
    const pending = new Map<string, (page: Page) => void>();
    const first = pendingLoader('first', pending);
    const second = pendingLoader('second', pending);
    const { replace } = renderField(first);
    await open();
    replace(second, 'second');
    await waitFor(() => expect(pending.has('second first')).toBe(true));
    await act(async () =>
      pending.get('first first')?.({ items: options(['first one']), cursor: 'f2' }),
    );
    await act(async () => pending.get('second first')?.({ items: options(['second one']) }));
    expect(optionLabels()).toEqual(['second one']);
  });

  it('UIC-SELECT-FIELD-5.4 stops paging when the loader is removed', async () => {
    const observers = stubObservers();
    const first = vi.fn<SelectFieldLoader>(async () => ({
      items: options(['from first']),
      cursor: 'first-next',
    }));
    const { replace } = renderField(first);
    await open();
    await waitFor(() => expect(optionLabels()).toEqual(['from first']));
    replace(undefined);
    reachEnd(observers);
    expect(first).toHaveBeenCalledTimes(1);
  });

  it('UIC-SELECT-FIELD-5.4 keeps paging a loader that is the same function each render', async () => {
    const observers = stubObservers();
    const load = vi.fn<SelectFieldLoader>(async (_query, _signal, cursor) =>
      cursor === undefined
        ? { items: options(['one']), cursor: 'next' }
        : { items: options(['two']) },
    );
    const { replace } = renderField(load);
    await open();
    await waitFor(() => expect(optionLabels()).toEqual(['one']));
    replace(load);
    reachEnd(observers);
    await waitFor(() => expect(optionLabels()).toEqual(['one', 'two']));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('UIC-SELECT-FIELD-5.4 UIC-SELECT-FIELD-5.5 keeps paging when the loader is a new function each render', async () => {
    const observers = stubObservers();
    const calls: string[] = [];
    const makeLoader =
      (name: string): SelectFieldLoader =>
      async (_query, _signal, cursor) => {
        calls.push(`${name} ${cursor ?? 'first'}`);
        return cursor === undefined
          ? { items: options([`${name} one`]), cursor: 'next' }
          : { items: options([`${name} two`]) };
      };
    const { replace } = renderField(makeLoader('a'));
    await open();
    await waitFor(() => expect(optionLabels()).toEqual(['a one']));
    replace(makeLoader('b'));
    replace(makeLoader('c'));
    reachEnd(observers);
    await waitFor(() => expect(optionLabels()).toEqual(['a one', 'c two']));
    expect(calls).toEqual(['a first', 'c next']);
  });

  it('UIC-SELECT-FIELD-5.5 searches once with an inline loader that updates state above the field', async () => {
    let calls = 0;
    function Host() {
      const [count, setCount] = useState(0);
      return (
        <>
          <SelectField
            label="Words"
            options={[]}
            minSearchLength={0}
            searchDelay={0}
            loadItems={async () => {
              calls += 1;
              setCount((previous) => previous + 1);
              return options(['one']);
            }}
          />
          <output aria-label="Searches">{count}</output>
        </>
      );
    }
    render(<Host />);
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Searches' })).toHaveTextContent('1'),
    );
    await act(
      () =>
        new Promise((resolve) => {
          setTimeout(resolve, 100);
        }),
    );
    expect(calls).toBe(1);
    expect(screen.getByRole('status', { name: 'Searches' })).toHaveTextContent('1');
  });

  it('UIC-SELECT-FIELD-5.5 searches the latest query again for a new search key', async () => {
    stubObservers();
    const load = vi.fn<SelectFieldLoader>(async (query) => options([`found ${query}`]));
    const { replace } = renderField(load);
    await open();
    await waitFor(() => expect(optionLabels()).toEqual(['found ']));
    replace(load, 'fruit');
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    replace(load, 'fruit');
    await act(
      () =>
        new Promise((resolve) => {
          setTimeout(resolve, 50);
        }),
    );
    expect(load).toHaveBeenCalledTimes(2);
  });
});
