import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { CommentComposer } from './comment-composer.js';

const field = () => screen.getByRole('textbox');
const submit = () => screen.getByRole('button', { name: 'Comment' });

describe('CommentComposer submission ownership', () => {
  it.each([true, false])(
    'UIC-COMMENT-COMPOSER-1.3 UIC-COMMENT-COMPOSER-1.5 holds pending across a remount and reconciles the saved copy (retyped %s)',
    async (retyped) => {
      const user = userEvent.setup();
      const accepted = deferred();
      const storage = createMemoryStorage();
      const onSubmit = vi.fn(() => accepted.promise);
      const editor = (id: string) => (
        <UiProvider storage={storage}>
          <CommentComposer key={id} persistKey="draft" onSubmit={onSubmit} />
        </UiProvider>
      );
      const { rerender, unmount } = render(editor('first'));
      await user.type(field(), 'Sent');
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(storage.getItem('draft')).toBe('"Sent"');
      rerender(editor('next'));
      expect(field()).toHaveValue('Sent');
      expect(submit()).toHaveAttribute('aria-disabled', 'true');
      await user.click(field());
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onSubmit).toHaveBeenCalledTimes(1);
      if (retyped) {
        await user.clear(field());
        await user.type(field(), 'Sent');
      }
      await act(async () => accepted.resolve());
      expect(field()).toHaveValue(retyped ? 'Sent' : '');
      unmount();
      expect(storage.getItem('draft')).toBe(retyped ? '"Sent"' : null);
    },
  );

  it('UIC-COMMENT-COMPOSER-1.3 clears matching copies and leaves another editor’s unsent draft in storage', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    const storage = createMemoryStorage({ draft: '"Sent"' });
    const { unmount } = render(
      <UiProvider storage={storage}>
        <CommentComposer label="First" persistKey="draft" onSubmit={() => accepted.promise} />
        <CommentComposer label="Other" persistKey="draft" onSubmit={vi.fn()} />
        <button type="button">Outside</button>
      </UiProvider>,
    );
    const first = screen.getByRole('textbox', { name: 'First' });
    const other = screen.getByRole('textbox', { name: 'Other' });
    await user.click(first);
    await user.keyboard('{Control>}{Enter}{/Control}');
    await user.clear(other);
    await user.type(other, 'Unsent');
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(storage.getItem('draft')).toBe('"Unsent"');
    await act(async () => accepted.resolve());
    expect(first).toHaveValue('');
    expect(other).toHaveValue('Unsent');
    unmount();
    expect(storage.getItem('draft')).toBe('"Unsent"');
  });

  it.each([true, false])(
    'UIC-COMMENT-COMPOSER-1.3 never removes a replacement stored around acceptance (written before %s)',
    async (before) => {
      const user = userEvent.setup();
      const accepted = deferred();
      const storage = createMemoryStorage({ draft: '"Sent"' });
      const { unmount } = render(
        <UiProvider storage={storage}>
          <CommentComposer persistKey="draft" onSubmit={() => accepted.promise} />
        </UiProvider>,
      );
      await user.click(submit());
      if (before) storage.setItem('draft', '"Unsent"');
      await act(async () => accepted.resolve());
      expect(field()).toHaveValue('');
      if (!before) {
        expect(storage.getItem('draft')).toBeNull();
        storage.setItem('draft', '"Unsent"');
      }
      unmount();
      expect(storage.getItem('draft')).toBe('"Unsent"');
    },
  );

  it.each([true, false])(
    'UIC-COMMENT-COMPOSER-1.3 keeps a controller separate from the previous uncontrolled send (accepted %s)',
    async (success) => {
      const user = userEvent.setup();
      const pending = deferred();
      const failure = new Error('Refused');
      const originalError = vi.fn();
      const onSubmitError = vi.fn();
      const onChange = vi.fn();
      const { rerender } = render(
        <CommentComposer
          defaultValue="Same"
          onSubmit={() => pending.promise}
          onSubmitError={originalError}
        />,
      );
      await user.click(submit());
      rerender(
        <CommentComposer
          value="Same"
          onSubmit={vi.fn()}
          onSubmitError={onSubmitError}
          onChange={onChange}
        />,
      );
      expect(submit()).not.toHaveAttribute('aria-disabled', 'true');
      await act(async () => (success ? pending.resolve() : pending.reject(failure)));
      expect(onChange).not.toHaveBeenCalled();
      expect(onSubmitError).not.toHaveBeenCalled();
      if (!success) expect(originalError).toHaveBeenCalledExactlyOnceWith(failure);
    },
  );

  it.each([true, false])(
    'UIC-COMMENT-COMPOSER-1.2 keeps the controller’s replacement during synchronous submit (changed key %s)',
    async (changedKey) => {
      const user = userEvent.setup();
      function Host() {
        const [value, setValue] = useState('Sent');
        const [key, setKey] = useState('original');
        return (
          <CommentComposer
            persistKey={key}
            value={value}
            onChange={setValue}
            onSubmit={() => {
              if (changedKey) flushSync(() => setKey('next'));
              else setValue('Queued');
            }}
          />
        );
      }
      render(<Host />);
      await user.click(submit());
      expect(field()).toHaveValue(changedKey ? 'Sent' : 'Queued');
    },
  );
});
