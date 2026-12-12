import { act, render, renderHook } from '@testing-library/react';
import { createRef, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createJsonCodec } from '../utils/json-codec.js';
import { requireDefined } from '../utils/require-defined.js';
import { type PersistentState, UiProvider, usePersistentState } from './provider.js';
import { createMemoryStorage, type UiStorage } from './storage.js';

/** A new adapter over `store` on each call, as a host that builds its adapter inline makes. */
const wrap = (store: UiStorage): UiStorage => ({
  getItem: (key) => store.getItem(key),
  setItem: (key, value) => store.setItem(key, value),
  removeItem: (key) => store.removeItem(key),
});

const textCodec = createJsonCodec((value): string => {
  if (typeof value !== 'string') throw new TypeError('Not stored text');
  return value;
});

/** A memory adapter that counts its writes. */
function countingStorage(): UiStorage & { writes: number } {
  const storage = createMemoryStorage();
  const counted = {
    writes: 0,
    getItem: (key: string) => storage.getItem(key),
    setItem: (key: string, value: string) => {
      counted.writes += 1;
      storage.setItem(key, value);
    },
    removeItem: (key: string) => storage.removeItem(key),
  };
  return counted;
}

/** A hook under a provider whose adapter the props choose, so a rerender can replace it. */
function renderWithAdapter(storage: UiStorage, key: string | undefined) {
  const result = createRef<PersistentState<string>>();
  function Probe({ stateKey }: { stateKey: string | undefined }) {
    result.current = usePersistentState(stateKey, '', { codec: textCodec, writeDelay: 300 });
    return null;
  }
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- renders Probe, which writes this call's result (a JSX use the rule does not count)
  const view = (props: { key: string | undefined; storage: UiStorage }) => (
    <UiProvider storage={props.storage}>
      <Probe stateKey={props.key} />
    </UiProvider>
  );
  const { rerender } = render(view({ key, storage }));
  return {
    result: {
      get current(): PersistentState<string> {
        return requireDefined(result.current);
      },
    },
    rerender: (props: { key: string | undefined; storage: UiStorage }) => rerender(view(props)),
  };
}

function renderDelayed(storage: UiStorage, initialKey = 'note') {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <UiProvider storage={storage}>{children}</UiProvider>
  );
  return renderHook(
    ({ key }) => usePersistentState(key, '', { codec: textCodec, writeDelay: 300 }),
    {
      initialProps: { key: initialKey },
      wrapper,
    },
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('persistent state with a write delay', () => {
  it('UIC-PROVIDER-6.3 persists immediate writes without queuing a timer', () => {
    vi.useFakeTimers();
    const storage = countingStorage();
    const { result } = renderHook(() => usePersistentState('note', '', { codec: textCodec }), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <UiProvider storage={storage}>{children}</UiProvider>
      ),
    });
    const timer = vi.spyOn(globalThis, 'setTimeout');
    act(() => result.current[1]('Pear'));
    expect(storage.getItem('note')).toBe('"Pear"');
    expect(timer).not.toHaveBeenCalled();
    timer.mockRestore();
  });

  it('UIC-PROVIDER-6.3 updates at once and writes a burst of changes once, after the pause', () => {
    vi.useFakeTimers();
    const storage = countingStorage();
    const { result } = renderDelayed(storage);
    for (const text of ['P', 'Pe', 'Pea', 'Pear', 'Pears']) act(() => result.current[1](text));
    expect(result.current[0]).toBe('Pears');
    expect(storage.writes).toBe(0);
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(storage.writes).toBe(0);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(storage.writes).toBe(1);
    expect(storage.getItem('note')).toBe('"Pears"');
  });

  it('UIC-PROVIDER-6.3 writes a pending change on flush, a key change, unmount and pagehide', () => {
    vi.useFakeTimers();
    const storage = countingStorage();
    const { result, rerender, unmount } = renderDelayed(storage);
    act(() => result.current[1]('Plum'));
    act(() => result.current[2]());
    expect(storage.getItem('note')).toBe('"Plum"');
    const setNote = result.current[1];
    act(() => setNote('Plums'));
    rerender({ key: 'other' });
    expect(storage.getItem('note')).toBe('"Plums"');
    expect(storage.getItem('other')).toBeNull();
    act(() => result.current[1]('Quince'));
    act(() => setNote('Late'));
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(storage.getItem('other')).toBe('"Quince"');
    act(() => result.current[1]('Quinces'));
    unmount();
    expect(storage.getItem('other')).toBe('"Quinces"');
    act(() => {
      vi.runAllTimers();
    });
    expect(storage.writes).toBe(4);
  });

  it('UIC-PROVIDER-6.3 keeps a pending change when a new adapter wraps the same store', () => {
    vi.useFakeTimers();
    const backing = createMemoryStorage({ note: '"Pear"' });
    const { result, rerender } = renderWithAdapter(wrap(backing), 'note');
    act(() => result.current[1]('Plum'));
    rerender({ key: 'note', storage: wrap(backing) });
    expect(backing.getItem('note')).toBe('"Plum"');
    expect(result.current[0]).toBe('Plum');
    act(() => result.current[1]((text) => `${text}s`));
    expect(result.current[0]).toBe('Plums');
  });

  it('UIC-PROVIDER-6.3 reads a different store as its own, writing the pending change to the old one', () => {
    vi.useFakeTimers();
    const first = createMemoryStorage({ note: '"Pear"' });
    const second = createMemoryStorage({ note: '"Fig"' });
    const { result, rerender } = renderWithAdapter(first, 'note');
    act(() => result.current[1]('Plum'));
    rerender({ key: 'note', storage: second });
    expect(first.getItem('note')).toBe('"Plum"');
    expect(second.getItem('note')).toBe('"Fig"');
    expect(result.current[0]).toBe('Fig');
  });

  it('UIC-PROVIDER-6.3 keeps plain state, with no key, across an adapter change', () => {
    vi.useFakeTimers();
    const backing = createMemoryStorage();
    const { result, rerender } = renderWithAdapter(wrap(backing), undefined);
    act(() => result.current[1]('Plum'));
    rerender({ key: undefined, storage: wrap(backing) });
    expect(result.current[0]).toBe('Plum');
    expect(backing.getItem('note')).toBeNull();
  });

  it('UIC-PROVIDER-6.3 writes a waiting change when the document becomes hidden', () => {
    vi.useFakeTimers();
    const storage = countingStorage();
    const { result } = renderDelayed(storage);
    act(() => result.current[1]('draft'));
    expect(storage.writes).toBe(0);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    visibility.mockRestore();
    expect(storage.getItem('note')).toBe('"draft"');
  });

  it('UIC-PROVIDER-6.3 removes an empty value from the adapter instead of writing it', () => {
    vi.useFakeTimers();
    const storage = createMemoryStorage({ draft: '"hello"' });
    const removeItem = vi.spyOn(storage, 'removeItem');
    const { result } = renderHook(
      () =>
        usePersistentState('draft', '', {
          codec: textCodec,
          writeDelay: 300,
          isEmpty: (value) => value === '',
        }),
      { wrapper: ({ children }) => <UiProvider storage={storage}>{children}</UiProvider> },
    );
    expect(result.current[0]).toBe('hello');
    act(() => result.current[1](''));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(removeItem).toHaveBeenCalledExactlyOnceWith('draft');
    expect(storage.getItem('draft')).toBeNull();
    act(() => result.current[1]('again'));
    act(() => result.current[2]());
    expect(storage.getItem('draft')).toBe('"again"');
  });

  it('UIC-PROVIDER-6.2 keeps rendering over an adapter or codec that throws', () => {
    const throwing: UiStorage = {
      getItem: () => {
        throw new Error('Storage is blocked');
      },
      setItem: () => {
        throw new Error('The quota is full');
      },
      removeItem: () => undefined,
    };
    const { result } = renderHook(() => usePersistentState('note', 'start', { codec: textCodec }), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <UiProvider storage={throwing}>{children}</UiProvider>
      ),
    });
    expect(result.current[0]).toBe('start');
    act(() => result.current[1]('next'));
    expect(result.current[0]).toBe('next');
    const failingCodec = {
      parse: (raw: string) => raw,
      stringify: (): string => {
        throw new TypeError('Cannot encode');
      },
    };
    const memory = createMemoryStorage();
    const { result: encoded } = renderHook(
      () => usePersistentState('note', 'a', { codec: failingCodec }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <UiProvider storage={memory}>{children}</UiProvider>
        ),
      },
    );
    act(() => encoded.current[1]('b'));
    expect(encoded.current[0]).toBe('b');
    expect(memory.getItem('note')).toBeNull();
  });
});
