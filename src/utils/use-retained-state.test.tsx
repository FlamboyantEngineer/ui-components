import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import {
  RetainedStateContext,
  useRetainedState,
  useRetainedStateReset,
} from './use-retained-state.js';
import { createValueStore } from './value-store.js';

it('UIC-CHAT-1.5 discards settled drafts without notifying other messages for an absent draft', () => {
  const stored = new Map([['tool-denial:other', 'Keep this']]);
  const store = createValueStore<ReadonlyMap<string, unknown>>(stored);
  const changed = vi.fn();
  store.subscribe(changed);
  const { rerender } = renderHook(({ id }) => useRetainedStateReset([id], true), {
    wrapper: ({ children }) => (
      <RetainedStateContext value={store}>{children}</RetainedStateContext>
    ),
    initialProps: { id: 'tool-denial:absent' },
  });
  expect(changed).not.toHaveBeenCalled();
  expect(store.get()).toBe(stored);
  rerender({ id: 'tool-denial:other' });
  expect(changed).toHaveBeenCalledOnce();
  expect(store.get().size).toBe(0);
});

it('UIC-CHAT-1.5 subscribes a retained input once and releases it when the key goes away', () => {
  const store = createValueStore<ReadonlyMap<string, unknown>>(new Map([['question-step:one', 2]]));
  const unsubscribe = vi.fn();
  const subscribe = vi.spyOn(store, 'subscribe').mockReturnValue(unsubscribe);
  const { result, rerender } = renderHook(({ id }) => useRetainedState(id, 0), {
    wrapper: ({ children }) => (
      <RetainedStateContext value={store}>{children}</RetainedStateContext>
    ),
    initialProps: { id: 'question-step:one' as string | undefined },
  });
  expect(result.current[0]).toBe(2);
  rerender({ id: 'question-step:one' });
  expect(subscribe).toHaveBeenCalledOnce();
  rerender({ id: undefined });
  expect(result.current[0]).toBe(0);
  expect(unsubscribe).toHaveBeenCalledOnce();
  expect(subscribe).toHaveBeenCalledOnce();
});
