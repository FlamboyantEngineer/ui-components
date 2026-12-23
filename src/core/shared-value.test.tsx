import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity } from 'react';
import { describe, expect, it } from 'vitest';
import { booleanCodec } from '../utils/json-codec.js';
import { UiProvider, useStorage } from './provider.js';
import { createMemoryStorage, createSafeStorage, type UiStorage } from './storage.js';
import { useStoredState } from './use-stored-state.js';

function Choice({ name, isShared = true }: { name: string; isShared?: boolean }) {
  const [isOn, setOn] = useStoredState('choice', false, {
    adapter: useStorage(),
    codec: booleanCodec,
    isShared,
  });
  return (
    <button type="button" aria-pressed={isOn} onClick={() => setOn((value) => !value)}>
      {name}
    </button>
  );
}

const pressed = (name: string) =>
  screen.getByRole('button', { name, hidden: true }).getAttribute('aria-pressed');

describe('a value shared by its key', () => {
  const full: UiStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('Quota exceeded');
    },
    removeItem: () => {},
  };
  it.each([
    ['a working store', createMemoryStorage()],
    ['a store that refuses writes', createSafeStorage(full)],
  ])('UIC-PROVIDER-6.5 follows a change made by another state over %s', async (_name, storage) => {
    const user = userEvent.setup();
    render(
      <UiProvider storage={storage}>
        <Choice name="First" />
        <Choice name="Second" />
        <Choice name="Own" isShared={false} />
        <UiProvider storage={createMemoryStorage()}>
          <Choice name="Elsewhere" />
        </UiProvider>
      </UiProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'First' }));
    expect(['First', 'Second', 'Own', 'Elsewhere'].map(pressed)).toEqual([
      'true',
      'true',
      'false',
      'false',
    ]);
    // The updater reads the value the other state set.
    await user.click(screen.getByRole('button', { name: 'Second' }));
    expect(['First', 'Second'].map(pressed)).toEqual(['false', 'false']);
  });

  it('UIC-PROVIDER-6.5 takes a change made while it was hidden', async () => {
    const user = userEvent.setup();
    const storage = createSafeStorage(full);
    const page = (mode: 'visible' | 'hidden') => (
      <UiProvider storage={storage}>
        <Choice name="First" />
        <Activity mode={mode}>
          <Choice name="Second" />
        </Activity>
      </UiProvider>
    );
    const { rerender } = render(page('visible'));
    rerender(page('hidden'));
    await user.click(screen.getByRole('button', { name: 'First' }));
    rerender(page('visible'));
    expect(pressed('Second')).toBe('true');
  });
});
