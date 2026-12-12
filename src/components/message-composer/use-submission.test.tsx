import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage, type UiStorage } from '../../core/storage.js';
import { MessageComposer, type MessageComposerProps } from './message-composer.js';

const input = () => screen.getByRole<HTMLTextAreaElement>('textbox');
const send = () => screen.getByRole('button', { name: 'Send' });
/** A draft as the composer stores it. */
const stored = (text: string) => JSON.stringify({ text, tokens: [] });

function renderInStorage(storage: UiStorage, props: MessageComposerProps) {
  const view = render(
    <UiProvider storage={storage}>
      <MessageComposer {...props} />
    </UiProvider>,
  );
  return {
    ...view,
    rerenderWith: (next: MessageComposerProps) =>
      view.rerender(
        <UiProvider storage={storage}>
          <MessageComposer {...next} />
        </UiProvider>,
      ),
  };
}

describe('MessageComposer sending', () => {
  it.each([true, false])(
    'UIC-MESSAGE-COMPOSER-3.9 clears an accepted send across Activity (settled while hidden %s)',
    async (hidden) => {
      const user = userEvent.setup();
      const accepted = deferred();
      const composer = (mode: 'hidden' | 'visible') => (
        <Activity mode={mode}>
          <MessageComposer defaultValue="Hello" onSubmit={() => accepted.promise} />
        </Activity>
      );
      const { rerender } = render(composer('visible'));
      await user.click(send());
      rerender(composer('hidden'));
      if (hidden) await act(async () => accepted.resolve());
      rerender(composer('visible'));
      if (!hidden) await act(async () => accepted.resolve());
      expect(input()).toHaveValue('');
      expect(send()).toHaveAttribute('aria-disabled', 'true');
    },
  );

  it('UIC-MESSAGE-COMPOSER-3.9 preserves a retyped draft through hidden acceptance', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    const composer = (mode: 'hidden' | 'visible') => (
      <Activity mode={mode}>
        <MessageComposer defaultValue="Hello" onSubmit={() => accepted.promise} />
      </Activity>
    );
    const { rerender } = render(composer('visible'));
    await user.click(send());
    await user.clear(input());
    await user.type(input(), 'Hello');
    rerender(composer('hidden'));
    await act(async () => accepted.resolve());
    rerender(composer('visible'));
    expect(input()).toHaveValue('Hello');
  });

  it('UIC-MESSAGE-COMPOSER-3.9 clears a controlled draft on reveal only under its original key', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    const change = vi.fn();
    const composer = (mode: 'hidden' | 'visible', key: string) => (
      <Activity mode={mode}>
        <MessageComposer
          value="Hello"
          persistKey={key}
          onChange={change}
          onSubmit={() => accepted.promise}
        />
      </Activity>
    );
    const { rerender } = render(composer('visible', 'A'));
    await user.click(send());
    rerender(composer('hidden', 'A'));
    await act(async () => accepted.resolve());
    expect(change).not.toHaveBeenCalled();
    rerender(composer('visible', 'B'));
    expect(change).not.toHaveBeenCalled();
    expect(input()).toHaveValue('Hello');
  });

  it('UIC-MESSAGE-COMPOSER-3.6 reads storage when control ends', () => {
    const storage = createMemoryStorage({ draft: stored('First') });
    const read = vi.spyOn(storage, 'getItem');
    const { rerenderWith } = renderInStorage(storage, { persistKey: 'draft', value: 'Host' });
    expect(input()).toHaveValue('Host');
    expect(read).not.toHaveBeenCalled();
    storage.setItem('draft', stored('Latest'));
    rerenderWith({ persistKey: 'draft' });
    expect(input()).toHaveValue('Latest');
  });

  it('UIC-MESSAGE-COMPOSER-3.9 holds the text while the host accepts it, sends once, then empties', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    const onSubmit = vi.fn(() => accepted.promise);
    const { container } = render(<MessageComposer onSubmit={onSubmit} />);
    await user.type(input(), 'Hello');
    const sendButton = send();
    await user.keyboard('{Enter}{Enter}');
    await user.click(sendButton);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('Hello');
    expect(input()).toHaveValue('Hello');
    expect(container.firstElementChild).toHaveAttribute('data-submitting', 'true');
    // The delayed spinner adds its accessible label while the host is still deciding.
    expect(sendButton).toHaveAccessibleName(/^Send( Sending)?$/);
    expect(sendButton).toHaveAttribute('aria-disabled', 'true');
    await act(async () => accepted.resolve());
    expect(input()).toHaveValue('');
    expect(container.firstElementChild).not.toHaveAttribute('data-submitting');
  });

  it('UIC-MESSAGE-COMPOSER-3.9 keeps the text when sending fails, reports it, and sends again once', async () => {
    const user = userEvent.setup();
    const failure = new Error('Offline');
    const onSubmitError = vi.fn();
    const onSubmit = vi
      .fn<(value: string) => Promise<void>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined);
    render(<MessageComposer onSubmit={onSubmit} onSubmitError={onSubmitError} />);
    await user.type(input(), 'Hello{Enter}');
    expect(onSubmitError).toHaveBeenCalledWith(failure);
    expect(input()).toHaveValue('Hello');
    expect(send()).not.toHaveAttribute('aria-disabled');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(input()).toHaveValue('');
    expect(onSubmitError).toHaveBeenCalledTimes(1);
  });

  it('UIC-MESSAGE-COMPOSER-3.9 keeps a message whose sending throws, and words typed while the host decides', async () => {
    const user = userEvent.setup();
    const onSubmitError = vi.fn();
    const { rerender } = render(
      <MessageComposer
        onSubmit={() => {
          throw new Error('Refused');
        }}
        onSubmitError={onSubmitError}
      />,
    );
    await user.type(input(), 'Hello{Enter}');
    expect(onSubmitError).toHaveBeenCalledTimes(1);
    expect(input()).toHaveValue('Hello');
    const accepted = deferred();
    rerender(<MessageComposer onSubmit={() => accepted.promise} />);
    await user.keyboard('{Enter}');
    await user.type(input(), ' again');
    await act(async () => accepted.resolve());
    expect(input()).toHaveValue('Hello again');
  });

  it('UIC-MESSAGE-COMPOSER-3.9 keeps the same words typed again while the host decides', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    render(<MessageComposer onSubmit={() => accepted.promise} />);
    await user.type(input(), 'Hello{Enter}');
    await user.clear(input());
    await user.type(input(), 'Hello');
    await act(async () => accepted.resolve());
    expect(input()).toHaveValue('Hello');
  });

  it('UIC-MESSAGE-COMPOSER-3.9 settles a message in the draft it was sent from', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const accepted = deferred();
    const onSubmit = vi.fn(() => accepted.promise);
    const { rerenderWith } = renderInStorage(storage, { persistKey: 'first', onSubmit });
    await user.type(input(), 'For the first{Enter}');
    rerenderWith({ persistKey: 'second', onSubmit });
    expect(input()).toHaveValue('');
    await user.type(input(), 'For the second');
    expect(send()).not.toHaveAttribute('aria-disabled');
    rerenderWith({ persistKey: 'first', onSubmit });
    expect(input()).toHaveValue('For the first');
    expect(send()).toHaveAttribute('aria-disabled', 'true');
    rerenderWith({ persistKey: 'second', onSubmit });
    await act(async () => accepted.resolve());
    expect(input()).toHaveValue('For the second');
    rerenderWith({ persistKey: 'first', onSubmit });
    expect(input()).toHaveValue('');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('UIC-MESSAGE-COMPOSER-3.9 clears the sent draft after edits to a different draft', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ first: stored('Sent text') });
    const accepted = deferred();
    const props = { persistKey: 'first', onSubmit: () => accepted.promise };
    const { rerenderWith } = renderInStorage(storage, props);
    await user.click(send());
    rerenderWith({ ...props, persistKey: 'second' });
    await user.type(input(), 'Another draft');
    rerenderWith(props);
    await act(async () => accepted.resolve());
    expect(input()).toHaveValue('');
    rerenderWith({ ...props, persistKey: 'second' });
    expect(input()).toHaveValue('Another draft');
  });

  it('UIC-MESSAGE-COMPOSER-3.9 keeps the same words typed again before leaving a draft', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ first: stored('Sent text') });
    const accepted = deferred();
    const props = { persistKey: 'first', onSubmit: () => accepted.promise };
    const { rerenderWith } = renderInStorage(storage, props);
    await user.click(send());
    await user.clear(input());
    await user.type(input(), 'Sent text');
    rerenderWith({ ...props, persistKey: 'second' });
    await act(async () => accepted.resolve());
    rerenderWith(props);
    expect(input()).toHaveValue('Sent text');
  });

  it('UIC-MESSAGE-COMPOSER-3.9 settles a message with the storage it was sent from, not another holding the same text', async () => {
    const user = userEvent.setup();
    const first = createMemoryStorage();
    const second = createMemoryStorage();
    first.setItem('draft', stored('Same text'));
    second.setItem('draft', stored('Same text'));
    const accepted = deferred();
    const onSubmit = vi.fn(() => accepted.promise);
    const props = { persistKey: 'draft', onSubmit };
    const view = render(
      <UiProvider storage={first}>
        <MessageComposer {...props} />
      </UiProvider>,
    );
    await user.click(send());
    view.rerender(
      <UiProvider storage={second}>
        <MessageComposer {...props} />
      </UiProvider>,
    );
    expect(input()).toHaveValue('Same text');
    expect(send()).not.toHaveAttribute('aria-disabled');
    await act(async () => accepted.resolve());
    expect(input()).toHaveValue('Same text');
    expect(second.getItem('draft')).toBe(stored('Same text'));
    expect(first.getItem('draft')).toBeNull();
  });

  it('UIC-MESSAGE-COMPOSER-3.9 keeps the draft a message left when it is refused after the storage changed', async () => {
    const user = userEvent.setup();
    const first = createMemoryStorage();
    const second = createMemoryStorage();
    const refused = deferred();
    const failure = new Error('Offline');
    const onSubmitError = vi.fn();
    const props = { persistKey: 'draft', onSubmit: () => refused.promise, onSubmitError };
    const view = render(
      <UiProvider storage={first}>
        <MessageComposer {...props} />
      </UiProvider>,
    );
    await user.type(input(), 'Hello{Enter}');
    view.rerender(
      <UiProvider storage={second}>
        <MessageComposer {...props} />
      </UiProvider>,
    );
    await act(async () => refused.reject(failure));
    expect(onSubmitError).toHaveBeenCalledWith(failure);
    expect(first.getItem('draft')).toBe(stored('Hello'));
  });

  it('UIC-MESSAGE-COMPOSER-3.9 empties the stored draft of a composer that unmounted while its message waited', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const accepted = deferred();
    const { unmount } = renderInStorage(storage, {
      persistKey: 'draft',
      onSubmit: () => accepted.promise,
    });
    await user.type(input(), 'Hello{Enter}');
    unmount();
    await act(async () => accepted.resolve());
    expect(storage.getItem('draft')).toBeNull();
  });

  it('UIC-MESSAGE-COMPOSER-3.9 holds a controlled draft by its key whatever the storage', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    const onChange = vi.fn();
    const props = {
      value: 'Hello',
      onChange,
      persistKey: 'draft',
      onSubmit: () => accepted.promise,
    };
    const first = createMemoryStorage();
    const second = createMemoryStorage();
    const view = render(
      <UiProvider storage={first}>
        <MessageComposer {...props} />
      </UiProvider>,
    );
    await user.click(send());
    view.rerender(
      <UiProvider storage={second}>
        <MessageComposer {...props} />
      </UiProvider>,
    );
    expect(send()).toHaveAttribute('aria-disabled', 'true');
    await act(async () => accepted.resolve());
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(second.getItem('draft')).toBeNull();
  });
});
