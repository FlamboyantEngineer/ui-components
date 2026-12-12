import { act, render, renderHook, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, startTransition, Suspense, use, useLayoutEffect, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { numberCodec } from '../utils/json-codec.js';
import { UiProvider, usePersistentState } from './provider.js';
import { createMemoryStorage, createSafeStorage, type UiStorage } from './storage.js';

function IncrementOnChange({ update }: { update: (action: (value: number) => number) => void }) {
  useLayoutEffect(() => update((value) => value + 1), [update]);
  return null;
}
function StorageCounter({ name }: { name: string }) {
  const [count, setCount] = usePersistentState(name, 0, { codec: numberCodec });
  return (
    <output>
      {count}
      <IncrementOnChange update={setCount} />
    </output>
  );
}

function useUncheckedCount() {
  // @ts-expect-error A persisted value is read back only through a codec that checks it.
  return usePersistentState('count', 0);
}
describe('persistent state ownership', () => {
  it('UIC-PROVIDER-6.1 reads a replacement adapter before writing under the same key', () => {
    const first = createMemoryStorage({ count: '2' });
    const second = createMemoryStorage({ count: '10' });
    let storage = first;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <UiProvider storage={storage}>{children}</UiProvider>
    );
    const { result, rerender } = renderHook(
      () => usePersistentState('count', 0, { codec: numberCodec }),
      { wrapper },
    );
    expect(result.current[0]).toBe(2);
    const setFirst = result.current[1];
    storage = second;
    rerender();
    act(() => setFirst(99));
    expect(result.current[0]).toBe(10);
    act(() => result.current[1]((value) => value + 1));
    expect(first.getItem('count')).toBe('2');
    expect(second.getItem('count')).toBe('11');
  });

  it('UIC-PROVIDER-6.1 reads each key and composes updates in the same event', () => {
    const storage = createMemoryStorage({ first: '2', second: '10' });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <UiProvider storage={storage}>{children}</UiProvider>
    );
    const { result, rerender } = renderHook(
      ({ key }) => usePersistentState(key, 0, { codec: numberCodec }),
      {
        initialProps: { key: 'first' },
        wrapper,
      },
    );
    rerender({ key: 'second' });
    act(() => {
      result.current[1]((value) => value + 1);
      result.current[1]((value) => value + 1);
    });
    expect(result.current[0]).toBe(12);
    expect(storage.getItem('second')).toBe('12');
    rerender({ key: 'first' });
    expect(result.current[0]).toBe(2);
  });

  it('UIC-PROVIDER-6.1 expires late writes even after returning to a key or unmounting', () => {
    const storage = createMemoryStorage({ first: '2', second: '10' });
    const { result, rerender, unmount } = renderHook(
      (key: string) => usePersistentState(key, 0, { codec: numberCodec }),
      {
        initialProps: 'first',
        wrapper: ({ children }) => <UiProvider storage={storage}>{children}</UiProvider>,
      },
    );
    const setFirst = result.current[1];
    rerender('first');
    expect(result.current[1]).toBe(setFirst);
    rerender('second');
    act(() => setFirst(99));
    expect(storage.getItem('second')).toBe('10');
    rerender('first');
    act(() =>
      setFirst(() => {
        throw new Error('Expired updater ran');
      }),
    );
    expect(result.current[0]).toBe(2);
    const setAgain = result.current[1];
    act(() => setAgain(3));
    unmount();
    act(() => setAgain(99));
    expect(storage.getItem('first')).toBe('3');
  });

  it('UIC-PROVIDER-6.1 accepts the new setter from a child layout effect', () => {
    const storage = createMemoryStorage({ first: '1', second: '2' });
    const counter = (name: string) => (
      <UiProvider storage={storage}>
        <StorageCounter name={name} />
      </UiProvider>
    );
    const { rerender } = render(counter('first'));
    expect(screen.getByRole('status')).toHaveTextContent('2');
    rerender(counter('second'));
    expect(screen.getByRole('status')).toHaveTextContent('3');
    expect(storage.getItem('second')).toBe('3');
    rerender(counter('first'));
    expect(screen.getByRole('status')).toHaveTextContent('3');
    expect(storage.getItem('first')).toBe('3');
  });

  it('UIC-PROVIDER-6.1 keeps unpersisted state when only the adapter changes', () => {
    let storage = createMemoryStorage();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <UiProvider storage={storage}>{children}</UiProvider>
    );
    const { result, rerender } = renderHook(
      () => usePersistentState(undefined, 0, { codec: numberCodec }),
      { wrapper },
    );
    act(() => result.current[1](3));
    storage = createMemoryStorage();
    rerender();
    expect(result.current[0]).toBe(3);
  });

  it('UIC-PROVIDER-6.1 keeps a suspended key change out of the visible counter', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ first: '2', second: '10' });
    const pending = new Promise<never>(() => {});
    function Counter({ storageKey }: { storageKey: string }) {
      const [count, setCount] = usePersistentState(storageKey, 0, { codec: numberCodec });
      if (storageKey === 'second') use(pending);
      return (
        <button type="button" onClick={() => setCount((value) => value + 1)}>
          Count {count}
        </button>
      );
    }
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- renders Counter, a component local to this test (a JSX use the rule does not count)
    function Example() {
      const [key, setKey] = useState('first');
      return (
        <>
          <button type="button" onClick={() => startTransition(() => setKey('second'))}>
            Switch counter
          </button>
          <Suspense fallback="Loading counter">
            <Counter storageKey={key} />
          </Suspense>
        </>
      );
    }
    render(
      <UiProvider storage={storage}>
        <Example />
      </UiProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Switch counter' }));
    await user.click(screen.getByRole('button', { name: 'Count 2' }));
    expect(storage.getItem('first')).toBe('3');
    expect(storage.getItem('second')).toBe('10');
  });
  it('UIC-PROVIDER-6.2 requires a codec', () => {
    expect(useUncheckedCount).toBeTypeOf('function');
  });
});

function StoredZoom() {
  const [value, setValue] = usePersistentState('zoom', 100, { codec: numberCodec });
  return (
    <button type="button" onClick={() => setValue((previous) => previous + 10)}>
      {value}
    </button>
  );
}
async function hydrate(serverStorage: UiStorage, clientStorage: UiStorage) {
  const host = document.createElement('div');
  document.body.append(host);
  host.innerHTML = renderToString(
    <UiProvider locale="en-US" storage={serverStorage}>
      <StoredZoom />
    </UiProvider>,
  );
  const serverText = host.textContent;
  const recoverable: unknown[] = [];
  let app: ReturnType<typeof hydrateRoot> | undefined;
  await act(async () => {
    app = hydrateRoot(
      host,
      <UiProvider locale="en-US" storage={clientStorage}>
        <StoredZoom />
      </UiProvider>,
      { onRecoverableError: (error) => recoverable.push(error) },
    );
  });
  return { serverText, recoverable, unmount: () => act(() => app?.unmount()) };
}
describe('persistent state hydration', () => {
  it('UIC-PROVIDER-6.1 hydrates the fallback, then adopts the stored value', async () => {
    const client = createMemoryStorage({ zoom: '150' });
    const { serverText, recoverable, unmount } = await hydrate(createMemoryStorage(), client);
    expect(serverText).toBe('100');
    expect(recoverable).toEqual([]);
    expect(screen.getByRole('button')).toHaveTextContent('150');
    expect(client.getItem('zoom')).toBe('150');
    await userEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button')).toHaveTextContent('160');
    expect(client.getItem('zoom')).toBe('160');
    unmount();
  });

  it('UIC-PROVIDER-6.1 renders the fallback on the server even when its adapter has a value', async () => {
    const { serverText, recoverable, unmount } = await hydrate(
      createMemoryStorage({ zoom: '120' }),
      createMemoryStorage(),
    );
    expect(serverText).toBe('100');
    expect(recoverable).toEqual([]);
    expect(screen.getByRole('button')).toHaveTextContent('100');
    unmount();
  });

  it('UIC-PROVIDER-6.1 reads the store in the first render of a client-only mount', () => {
    const storage = createMemoryStorage({ zoom: '150' });
    const seen: number[] = [];
    function Probe() {
      const [value] = usePersistentState('zoom', 100, { codec: numberCodec });
      seen.push(value);
      return null;
    }
    render(
      <UiProvider storage={storage}>
        <Probe />
      </UiProvider>,
    );
    expect(seen[0]).toBe(150);
  });
});

function Count() {
  const [count] = usePersistentState('count', 0, { codec: numberCodec });
  return <output>{count}</output>;
}
describe('createSafeStorage', () => {
  it('UIC-PROVIDER-6.1 keeps one adapter for a storage wrapped while rendering', () => {
    const store = createMemoryStorage({ count: '4' });
    let reads = 0;
    const counted: UiStorage = {
      ...store,
      getItem: (key) => {
        reads += 1;
        return store.getItem(key);
      },
    };
    expect(createSafeStorage(counted)).toBe(createSafeStorage(counted));
    function Host({ tick }: { tick: number }) {
      return (
        <UiProvider storage={createSafeStorage(counted)}>
          <span>{tick}</span>
          <Count />
        </UiProvider>
      );
    }
    const { rerender } = render(<Host tick={0} />);
    expect(screen.getByRole('status')).toHaveTextContent('4');
    const settled = reads;
    rerender(<Host tick={1} />);
    rerender(<Host tick={2} />);
    expect(reads).toBe(settled);
  });
});
