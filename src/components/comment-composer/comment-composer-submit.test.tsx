import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage, type UiStorage } from '../../core/storage.js';
import { CommentComposer, type CommentComposerProps } from './comment-composer.js';

const box = () => screen.getByRole<HTMLTextAreaElement>('textbox');
const submitButton = () => screen.getByRole('button', { name: 'Comment' });

function renderInStorage(storage: UiStorage, props: CommentComposerProps) {
  const view = render(
    <UiProvider storage={storage}>
      <CommentComposer {...props} />
    </UiProvider>,
  );
  return {
    ...view,
    rerenderWith: (nextStorage: UiStorage, next: CommentComposerProps) =>
      view.rerender(
        <UiProvider storage={nextStorage}>
          <CommentComposer {...next} />
        </UiProvider>,
      ),
  };
}

describe('CommentComposer submission', () => {
  it('UIC-COMMENT-COMPOSER-1.3 waits for reveal before notifying the controller of an accepted comment', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    const onChange = vi.fn();
    const editor = (mode: 'hidden' | 'visible') => (
      <Activity mode={mode}>
        <CommentComposer value="Hello" onChange={onChange} onSubmit={() => accepted.promise} />
      </Activity>
    );
    const { rerender } = render(editor('visible'));
    await user.click(submitButton());
    rerender(editor('hidden'));
    await act(async () => accepted.resolve());
    expect(onChange).not.toHaveBeenCalled();
    rerender(editor('visible'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('');
  });

  it.each([true, false])(
    'UIC-COMMENT-COMPOSER-1.3 preserves newer storage while hidden (new draft %s)',
    async (replaced) => {
      const user = userEvent.setup();
      const accepted = deferred();
      const storage = createMemoryStorage({ draft: '"Hello"' });
      const editor = (mode: 'hidden' | 'visible') => (
        <UiProvider storage={storage}>
          <Activity mode={mode}>
            <CommentComposer persistKey="draft" onSubmit={() => accepted.promise} />
          </Activity>
        </UiProvider>
      );
      const { rerender } = render(editor('visible'));
      await user.click(submitButton());
      rerender(editor('hidden'));
      await act(async () => accepted.resolve());
      expect(storage.getItem('draft')).toBeNull();
      if (replaced) storage.setItem('draft', '"Latest"');
      rerender(editor('visible'));
      expect(box()).toHaveValue(replaced ? 'Latest' : '');
      expect(storage.getItem('draft')).toBe(replaced ? '"Latest"' : null);
    },
  );

  it('UIC-COMMENT-COMPOSER-1.5 UIC-COMPOSITION-5.1 keeps the last controlled draft on release without storage', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const props = { onChange, onSubmit: vi.fn(), defaultValue: 'Default' };
    const { rerender } = render(<CommentComposer {...props} value="Earlier" />);
    rerender(<CommentComposer {...props} value="Latest" />);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    rerender(<CommentComposer {...props} />);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('controlled to uncontrolled'),
    );
    warn.mockRestore();
    expect(box()).toHaveValue('Latest');
    expect(onChange).not.toHaveBeenCalled();
    await user.type(box(), '!');
    expect(box()).toHaveValue('Latest!');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Latest!');
  });

  it('UIC-COMMENT-COMPOSER-1.5 reads the latest stored draft on release only', () => {
    const storage = createMemoryStorage({ draft: '"First"' });
    const read = vi.spyOn(storage, 'getItem');
    const props = { onSubmit: vi.fn(), persistKey: 'draft' };
    const { rerenderWith } = renderInStorage(storage, { ...props, value: 'Host' });
    expect(box()).toHaveValue('Host');
    expect(read).not.toHaveBeenCalled();
    storage.setItem('draft', '"Latest"');
    rerenderWith(storage, props);
    expect(box()).toHaveValue('Latest');
  });

  it('UIC-COMMENT-COMPOSER-1.3 keeps a draft typed while a submit settles', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    const onSubmit = vi.fn(() => accepted.promise);
    render(<CommentComposer defaultValue="Submitted " onSubmit={onSubmit} />);
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith('Submitted ');
    await user.clear(box());
    await user.type(box(), 'Next draft');
    await act(async () => accepted.resolve());
    expect(box()).toHaveValue('Next draft');
  });

  it('UIC-COMMENT-COMPOSER-1.3 settles a submit in the stored draft it came from', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ A: '"Comment A"', B: '"Draft B"' });
    const accepted = deferred();
    const onSubmit = vi.fn(() => accepted.promise);
    const { container, rerenderWith } = renderInStorage(storage, { persistKey: 'A', onSubmit });
    await user.click(submitButton());
    rerenderWith(storage, { persistKey: 'B', onSubmit });
    expect(box()).toHaveValue('Draft B');
    expect(container.firstElementChild).not.toHaveAttribute('data-pending');
    await act(async () => accepted.resolve());
    expect(box()).toHaveValue('Draft B');
    expect(storage.getItem('B')).toBe('"Draft B"');
    expect(storage.getItem('A')).toBeNull();
    rerenderWith(storage, { persistKey: 'A', onSubmit });
    expect(box()).toHaveValue('');
  });

  it('UIC-COMMENT-COMPOSER-1.3 settles a submit in the storage it came from', async () => {
    const user = userEvent.setup();
    const first = createMemoryStorage({ draft: '"Same text"' });
    const second = createMemoryStorage({ draft: '"Same text"' });
    const accepted = deferred();
    const onSubmit = () => accepted.promise;
    const { rerenderWith } = renderInStorage(first, { persistKey: 'draft', onSubmit });
    await user.click(submitButton());
    rerenderWith(second, { persistKey: 'draft', onSubmit });
    await act(async () => accepted.resolve());
    expect(box()).toHaveValue('Same text');
    expect(second.getItem('draft')).toBe('"Same text"');
    expect(first.getItem('draft')).toBeNull();
  });

  it('UIC-COMMENT-COMPOSER-1.3 clears the submitted draft after edits to another draft', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ A: '"Submitted draft"' });
    const accepted = deferred();
    const props = { persistKey: 'A', onSubmit: () => accepted.promise };
    const { rerenderWith } = renderInStorage(storage, props);
    await user.click(submitButton());
    rerenderWith(storage, { ...props, persistKey: 'B' });
    await user.type(box(), 'Another draft');
    rerenderWith(storage, props);
    await act(async () => accepted.resolve());
    expect(box()).toHaveValue('');
    rerenderWith(storage, { ...props, persistKey: 'B' });
    expect(box()).toHaveValue('Another draft');
  });

  it('UIC-COMMENT-COMPOSER-1.3 empties the stored draft of a composer that unmounted while it submitted', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ draft: '"Leaving"' });
    const accepted = deferred();
    const props = { persistKey: 'draft', onSubmit: () => accepted.promise };
    const { unmount } = renderInStorage(storage, props);
    await user.click(submitButton());
    unmount();
    await act(async () => accepted.resolve());
    expect(storage.getItem('draft')).toBeNull();
    renderInStorage(storage, props);
    expect(box()).toHaveValue('');
  });

  it.each(['getItem', 'removeItem'] as const)(
    'UIC-COMMENT-COMPOSER-1.3 settles a send after the original adapter refuses %s',
    async (method) => {
      const user = userEvent.setup();
      const storage = createMemoryStorage({ A: '"Comment A"', B: '"Draft B"' });
      const accepted = deferred();
      const onSubmit = () => accepted.promise;
      const { rerenderWith } = renderInStorage(storage, { persistKey: 'A', onSubmit });
      await user.click(submitButton());
      rerenderWith(storage, { persistKey: 'B', onSubmit });
      const denied = vi.spyOn(storage, method).mockImplementation(() => {
        throw new Error('Storage unavailable');
      });
      await act(async () => accepted.resolve());
      expect(denied).toHaveBeenCalled();
      denied.mockRestore();
      expect(box()).toHaveValue('Draft B');
      expect(storage.getItem('A')).toBe('"Comment A"');
    },
  );

  it('UIC-COMMENT-COMPOSER-1.3 leaves the newer draft when a submit is refused late', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ A: '"Comment A"', B: '"Draft B"' });
    const refused = deferred();
    const onSubmit = () => refused.promise;
    const onSubmitError = vi.fn();
    const { rerenderWith } = renderInStorage(storage, { persistKey: 'A', onSubmit, onSubmitError });
    await user.click(submitButton());
    rerenderWith(storage, { persistKey: 'B', onSubmit, onSubmitError });
    await act(async () => refused.reject(new Error('offline')));
    expect(box()).toHaveValue('Draft B');
    expect(storage.getItem('A')).toBe('"Comment A"');
  });

  it.each(['key', 'adapter'])(
    'UIC-COMMENT-COMPOSER-1.3 keeps a late error out of another draft after a change of %s',
    async (changed) => {
      const user = userEvent.setup();
      const storage = createMemoryStorage({ A: '"Comment A"', B: '"Draft B"' });
      const refused = deferred();
      const onSubmit = () => refused.promise;
      const { rerenderWith } = renderInStorage(storage, { persistKey: 'A', onSubmit });
      await user.click(submitButton());
      if (changed === 'key') rerenderWith(storage, { persistKey: 'B', onSubmit });
      else rerenderWith(createMemoryStorage({ A: '"Draft B"' }), { persistKey: 'A', onSubmit });
      await act(async () => refused.reject(new Error('offline')));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(box()).toHaveValue('Draft B');
      expect(storage.getItem('A')).toBe('"Comment A"');
    },
  );

  it('UIC-COMMENT-COMPOSER-1.3 clears a controlled draft only while it is the one submitted', async () => {
    const user = userEvent.setup();
    const accepted = deferred();
    function Controlled() {
      const [value, setValue] = useState('Kept');
      return (
        <CommentComposer value={value} onChange={setValue} onSubmit={() => accepted.promise} />
      );
    }
    render(<Controlled />);
    await user.click(submitButton());
    await user.type(box(), ' longer');
    await act(async () => accepted.resolve());
    expect(box()).toHaveValue('Kept longer');
  });

  it('UIC-COMMENT-COMPOSER-1.3 reports a submit that throws and keeps the draft', async () => {
    const user = userEvent.setup();
    const failure = new Error('Refused');
    const onSubmitError = vi.fn();
    render(
      <CommentComposer
        onSubmit={() => {
          throw failure;
        }}
        onSubmitError={onSubmitError}
      />,
    );
    await user.type(box(), 'Bring figs');
    await user.click(submitButton());
    expect(onSubmitError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(box()).toHaveValue('Bring figs');
  });

  it('UIC-COMMENT-COMPOSER-1.5 writes a stored draft once typing pauses, and at once when focus leaves', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    render(
      <UiProvider storage={storage}>
        <CommentComposer persistKey="draft" onSubmit={vi.fn()} />
        <button type="button">Elsewhere</button>
      </UiProvider>,
    );
    await user.type(box(), 'Fig');
    expect(storage.getItem('draft')).toBeNull();
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 350);
      });
    });
    expect(storage.getItem('draft')).toBe('"Fig"');
    await user.type(box(), 's');
    expect(storage.getItem('draft')).toBe('"Fig"');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(storage.getItem('draft')).toBe('"Figs"');
  });
});
