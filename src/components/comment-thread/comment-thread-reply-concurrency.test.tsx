import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { requireDefined } from '../../utils/require-defined.js';
import { CommentThread } from './comment-thread.js';
import { type CommentEditorOptions, CommentThreadReply } from './comment-thread-reply.js';
import { CommentThreadReply as FormattedReply } from './formatted/comment-thread-reply.js';

const author = { name: 'Ana' };
const row = { author, text: 'First' };
const trigger = () => screen.getByRole('button', { name: 'Comment actions' });
const editor = () => screen.getByRole('textbox', { name: 'Edit comment' });
const action = (name: string) => screen.findByRole('menuitem', { name });
type User = ReturnType<typeof userEvent.setup>;

async function choose(user: User, name: string) {
  await user.click(trigger());
  await user.click(await action(name));
}

async function confirm(user: User) {
  await choose(user, 'Delete');
  const dialog = await screen.findByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
}

describe('CommentThreadReply concurrent actions', () => {
  it('UIC-COMMENT-THREAD-2.4 dismisses a pending confirmation without losing the lock or a late failure', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const onDelete = vi.fn(() => task.promise);
    const props = { ...row, onDelete, onEdit: vi.fn() };
    const { rerender } = render(<CommentThreadReply {...props} />);
    await confirm(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    rerender(<CommentThreadReply {...props} confirmsDelete={false} />);
    await user.click(trigger());
    const remove = await action('Delete');
    expect(remove).toHaveAttribute('data-pending', 'true');
    expect(await action('Edit')).toHaveAttribute('aria-disabled', 'true');
    await user.click(remove);
    expect(onDelete).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    await act(async () => task.reject(new Error('private details')));
    expect(screen.getByRole('alert')).toHaveTextContent('The action could not be completed.');
  });

  it('UIC-COMMENT-THREAD-2.7 retains a delete across permission changes and reports a late error to the host', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const onDelete = vi.fn(() => task.promise);
    const onDeleteError = vi.fn();
    const view = (isReadOnly: boolean) => (
      <CommentThread isReadOnly={isReadOnly}>
        <CommentThreadReply {...row} onDelete={onDelete} onDeleteError={onDeleteError} />
      </CommentThread>
    );
    const { rerender } = render(view(false));
    await confirm(user);
    rerender(view(true));
    rerender(view(false));
    await user.click(trigger());
    expect(await action('Delete')).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    const reason = new Error('Refused');
    await act(async () => task.reject(reason));
    expect(onDeleteError).toHaveBeenCalledExactlyOnceWith(reason);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await choose(user, 'Delete');
    expect(await screen.findByRole('alertdialog')).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-2.3 blocks Delete and a second save until a withdrawn edit settles', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const onEdit = vi.fn(() => task.promise);
    const onDelete = vi.fn();
    const reply = <CommentThreadReply {...row} onEdit={onEdit} onDelete={onDelete} />;
    const { rerender } = render(reply);
    await choose(user, 'Edit');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(trigger());
    expect(await action('Delete')).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    rerender(<CommentThreadReply {...row} onDelete={onDelete} />);
    rerender(reply);
    await user.click(trigger());
    expect(await action('Edit')).toHaveAttribute('aria-disabled', 'true');
    expect(await action('Delete')).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    await act(async () => task.resolve());
    await choose(user, 'Edit');
    expect(editor()).toHaveValue('First');
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('UIC-COMMENT-THREAD-2.3 blocks a retained custom submit while deleting, then accepts it after failure', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const onEdit = vi.fn();
    const renderEditor = vi.fn((_options: CommentEditorOptions) => <p>Editor</p>);
    render(
      <CommentThreadReply
        {...row}
        onDelete={() => task.promise}
        onEdit={onEdit}
        renderEditor={renderEditor}
        confirmsDelete={false}
      />,
    );
    await choose(user, 'Edit');
    const { onSubmit } = requireDefined(renderEditor.mock.lastCall)[0];
    await choose(user, 'Delete');
    act(() => {
      void onSubmit('Too early');
    });
    expect(onEdit).not.toHaveBeenCalled();
    await act(async () => task.reject(new Error('Failed')));
    act(() => {
      void onSubmit('Try again');
    });
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('Try again');
  });

  it.each(['accepted', 'rejected', 'changed'])(
    'UIC-COMMENT-THREAD-2.3 reconciles a save on Activity reveal (%s)',
    async (outcome) => {
      const user = userEvent.setup();
      const task = deferred();
      const onEdit = () => task.promise;
      const view = (mode: 'hidden' | 'visible') => (
        <Activity mode={mode}>
          <CommentThreadReply {...row} onEdit={onEdit} />
        </Activity>
      );
      const { rerender } = render(view('visible'));
      await choose(user, 'Edit');
      await user.type(editor(), ' draft');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      if (outcome === 'changed') await user.type(editor(), ' plus changes');
      rerender(view('hidden'));
      await act(async () =>
        outcome === 'rejected' ? task.reject(new Error('Try again')) : task.resolve(),
      );
      rerender(view('visible'));
      if (outcome === 'accepted') expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      else if (outcome === 'changed') expect(editor()).toHaveValue('First draft plus changes');
      else {
        expect(editor()).toHaveValue('First draft');
        expect(screen.getByRole('alert')).toHaveTextContent('Try again');
      }
    },
  );

  it.each([CommentThreadReply, FormattedReply])(
    'UIC-COMMENT-THREAD-2.1 skips unchanged editor renders and resets a standalone reply on id change (%#)',
    async (Reply) => {
      const user = userEvent.setup();
      const renderEditor = vi.fn((_options: CommentEditorOptions) => <p>Editor</p>);
      const props = { ...row, renderEditor, onEdit: vi.fn() };
      const { rerender } = render(<Reply {...props} id="a" />);
      await choose(user, 'Edit');
      renderEditor.mockClear();
      rerender(<Reply {...props} id="a" />);
      expect(renderEditor).not.toHaveBeenCalled();
      const onEdit = vi.fn();
      rerender(<Reply {...props} onEdit={onEdit} id="a" />);
      const retained = requireDefined(renderEditor.mock.lastCall)[0];
      rerender(<Reply {...props} id="b" />);
      expect(screen.queryByText('Editor')).not.toBeInTheDocument();
      act(() => {
        void retained.onSubmit('Old');
      });
      expect(onEdit).not.toHaveBeenCalled();
    },
  );
});

describe('CommentThreadReply visibility', () => {
  it.each([true, false])(
    'UIC-COMMENT-THREAD-1.5 UIC-COMMENT-THREAD-2.4 keeps a deleting row visible when replies arrive (confirms %s)',
    async (confirmsDelete) => {
      const user = userEvent.setup();
      const task = deferred();
      const onDelete = vi.fn(() => task.promise);
      const view = (added: boolean) => (
        <CommentThread visibleReplies={1} confirmsDelete={confirmsDelete}>
          <CommentThreadReply {...row} key="first" />
          <CommentThreadReply {...row} key="second" onDelete={onDelete} />
          {added ? <CommentThreadReply {...row} key="last" /> : null}
        </CommentThread>
      );
      const { rerender } = render(view(false));
      await choose(user, 'Delete');
      rerender(view(true));
      if (confirmsDelete) {
        const dialog = screen.getByRole('alertdialog');
        await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
        await user.keyboard('{Escape}');
      }
      expect(screen.getAllByRole('article')).toHaveLength(3);
      await user.click(trigger());
      expect(await action('Delete')).toHaveAttribute('data-pending', 'true');
      await user.keyboard('{Escape}');
      await act(async () => task.resolve());
      expect(onDelete).toHaveBeenCalledTimes(1);
    },
  );

  it('UIC-COMMENT-THREAD-1.19 UIC-COMMENT-THREAD-2.7 closes body actions when collapsed and keeps header actions available', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const view = (isExpanded: boolean, firstInMenu = false) => (
      <CommentThread isCollapsible isExpanded={isExpanded} firstInMenu={firstInMenu}>
        <CommentThreadReply {...row} onDelete={onDelete} />
      </CommentThread>
    );
    const { rerender } = render(view(true));
    await user.click(trigger());
    expect(await action('Delete')).toBeVisible();
    rerender(view(false));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    rerender(view(true));
    await choose(user, 'Delete');
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    rerender(view(false));
    rerender(view(true));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    rerender(view(false, true));
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(await action('Delete'));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
