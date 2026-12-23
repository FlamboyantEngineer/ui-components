import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity } from 'react';
import { describe, expect, it } from 'vitest';
import { MessageComposer } from '../components/message-composer/message-composer.js';
import { UiProvider } from './provider.js';
import { createMemoryStorage, createSafeStorage, type UiStorage } from './storage.js';

const accept = () => {};

function renderComposer(storage: UiStorage, defaultValue?: string) {
  const ui = (mode: 'visible' | 'hidden') => (
    <UiProvider storage={storage}>
      <Activity mode={mode}>
        <MessageComposer
          persistKey="draft"
          defaultValue={defaultValue}
          onSubmit={accept}
          aria-label="Message"
        />
      </Activity>
    </UiProvider>
  );
  const { rerender } = render(ui('visible'));
  return {
    hideAndShow: (whileHidden?: () => void) => {
      rerender(ui('hidden'));
      whileHidden?.();
      rerender(ui('visible'));
    },
  };
}

describe('persisted state hidden and shown again', () => {
  it('UIC-PROVIDER-6.3 keeps text the store refused to save', async () => {
    const user = userEvent.setup();
    const memory = createMemoryStorage();
    let isFull = false;
    const storage = createSafeStorage({
      ...memory,
      setItem: (key, value) => {
        if (isFull) throw new Error('Quota exceeded');
        memory.setItem(key, value);
      },
    });
    const { hideAndShow } = renderComposer(storage);
    const input = screen.getByRole('textbox', { name: 'Message' });
    await user.type(input, 'one');
    act(() => input.blur());
    expect(memory.getItem('draft')).toContain('one');
    isFull = true;
    await user.type(input, ' two');
    hideAndShow();
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('one two');
  });

  it('UIC-PROVIDER-6.3 keeps a cleared draft empty instead of its default', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ draft: '{"text":"stored","tokens":[]}' });
    const { hideAndShow } = renderComposer(storage, 'Hi there');
    const input = screen.getByRole('textbox', { name: 'Message' });
    expect(input).toHaveValue('stored');
    await user.clear(input);
    hideAndShow();
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('');
  });

  it('UIC-PROVIDER-6.3 shows the text stored while it was hidden', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const { hideAndShow } = renderComposer(storage);
    const input = screen.getByRole('textbox', { name: 'Message' });
    await user.type(input, 'one');
    hideAndShow(() => storage.setItem('draft', '{"text":"newer","tokens":[]}'));
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('newer');
  });
});
