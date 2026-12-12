import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { elementOf } from '../../../test/elements.js';
import { parseMentions } from '../comment-composer/comment-mentions.js';
import { createCommentMentions } from '../comment-composer/rich/create-comment-mentions.js';
import { CommentThread } from './comment-thread.js';
import { CommentThreadReply } from './comment-thread-reply.js';

const author = { name: 'Ana' };

describe('CommentThread identity', () => {
  it('UIC-COMMENT-THREAD-1.15 keeps the menu closed after all actions disappear and return', async () => {
    const user = userEvent.setup();
    const items = [{ id: 'copy', label: 'Copy' }];
    const view = (visible: boolean) => (
      <CommentThread quote="Text" menuItems={visible ? items : []} />
    );
    const { rerender } = render(view(true));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await screen.findByRole('menu');
    rerender(view(false));
    rerender(view(true));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('UIC-COMMENT-THREAD-1.1 scopes identical keys to their own nested groups', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const row = (name: string) => (
      <CommentThreadReply key="same" author={{ name }} text={name} onEdit={onEdit} />
    );
    const view = (both: boolean) => (
      <CommentThread>
        {both ? [row('Ana')] : []}
        {[row('Ben')]}
      </CommentThread>
    );
    const { rerender } = render(view(true));
    await user.click(within(screen.getByRole('article', { name: 'Ana' })).getByRole('button'));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(screen.getByRole('textbox')).toHaveValue('Ana');
    rerender(view(false));
    expect(screen.getByRole('article', { name: 'Ben' })).toHaveTextContent('Ben');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.15 closes a menu whose focused Delete belonged to the old opener', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const view = (withFirst: boolean) => (
      <CommentThread firstInMenu confirmsDelete={false}>
        {withFirst && <CommentThreadReply key="first" author={author} onDelete={onDelete} />}
        <CommentThreadReply key="second" author={author} onDelete={onDelete} />
      </CommentThread>
    );
    const { rerender } = render(view(true));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const item = await screen.findByRole('menuitem', { name: 'Delete' });
    act(() => item.focus());
    rerender(view(false));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await user.keyboard('{Enter}');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('UIC-COMMENT-THREAD-1.1 UIC-COMMENT-THREAD-1.8 keeps unkeyed editors with their IDs through promotion and removal', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const view = (first: string, second: string) => (
      <CommentThread>
        <CommentThreadReply id={first} author={{ name: first }} text={first} onEdit={onEdit} />
        <CommentThreadReply id={second} author={{ name: second }} text={second} onEdit={onEdit} />
      </CommentThread>
    );
    const { rerender } = render(view('Ana', 'Ben'));
    await user.click(within(screen.getByRole('article', { name: 'Ben' })).getByRole('button'));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const draft = screen.getByRole('textbox');
    await user.type(draft, ' only');
    rerender(view('Ben', 'Cam'));
    expect(screen.getByRole('textbox')).toBe(draft);
    expect(draft).toHaveValue('Ben only');
    rerender(view('Cam', 'Dev'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Cam' })).getByRole('button')).toHaveFocus();
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('UIC-COMMENT-THREAD-1.1 drops a confirmation when a different ID replaces an unkeyed row', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const view = (id: string) => (
      <CommentThread>
        <CommentThreadReply id={id} author={author} onDelete={onDelete} />
        <CommentThreadReply id="next" author={{ name: 'Ben' }} onDelete={onDelete} />
      </CommentThread>
    );
    const { rerender } = render(view('a'));
    await user.click(within(screen.getByRole('article', { name: 'Ana' })).getByRole('button'));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await screen.findByRole('alertdialog');
    rerender(view('b'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        within(screen.getByRole('article', { name: 'Ben' })).getByRole('button'),
      ).toHaveFocus(),
    );
  });

  it('UIC-COMMENT-THREAD-1.9 clears a local draft if the DOM id is the only identity and changes', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { rerender } = render(<CommentThread id="one" reply={{ onSubmit }} />);
    await user.type(screen.getByRole('textbox'), 'Only for one');
    rerender(<CommentThread id="two" reply={{ onSubmit }} />);
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('UIC-COMMENT-THREAD-1.9 scopes drafts and pending submissions to the explicit threadKey', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const onSubmit = vi.fn(() => task.promise);
    const view = (id: string, threadKey: string | number) => (
      <CommentThread id={id} threadKey={threadKey} reply={{ onSubmit }} />
    );
    const { rerender } = render(view('one', 1));
    await user.type(screen.getByRole('textbox'), 'First');
    rerender(view('two', 1));
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    expect(onSubmit).toHaveBeenCalledWith('First');
    rerender(view('two', '1'));
    const second = screen.getByRole('textbox');
    expect(second).toHaveValue('');
    await user.type(second, 'Second');
    await act(async () => task.resolve());
    expect(second).toHaveValue('Second');
  });

  it('UIC-COMMENT-THREAD-1.2 skips unchanged hidden drafts during activity updates', () => {
    const parse = vi.fn(parseMentions);
    const mentions = createCommentMentions({ search: () => Promise.resolve([]), parse });
    const onSubmit = vi.fn();
    const view = (label: string) => (
      <CommentThread
        mentions={mentions}
        reply={{ onSubmit, visibility: 'selected', defaultValue: 'Hi @[Lee](l)' }}
        activity={[{ key: 'typing', kind: 'typing', label }]}
      />
    );
    const { rerender } = render(view('Writing'));
    expect(parse).toHaveBeenCalled();
    parse.mockClear();
    rerender(view('Still writing'));
    expect(screen.getByRole('status')).toHaveTextContent('Still writing');
    expect(parse).not.toHaveBeenCalled();
  });

  it.each([
    { isResolved: true },
    { isReadOnly: true },
    { isExpanded: false },
    { isSelected: false },
  ])(
    'UIC-COMMENT-THREAD-1.3 excludes the mounted editor from its form when hidden by %o',
    (hidden) => {
      const view = (hide: boolean) => (
        <form aria-label="Form">
          <CommentThread
            isCollapsible
            isExpanded
            isSelected
            isResolved={false}
            composerVisibility="selected"
            composer={<input required name="notes" aria-label="Notes" />}
            {...(hide && hidden)}
          />
        </form>
      );
      const { rerender } = render(view(false));
      const form = elementOf(screen.getByRole('form'), 'HTMLFormElement');
      const input = screen.getByRole('textbox');
      expect(form.checkValidity()).toBe(false);
      expect(new FormData(form).has('notes')).toBe(true);
      rerender(view(true));
      expect(form.checkValidity()).toBe(true);
      expect(new FormData(form).has('notes')).toBe(false);
      rerender(view(false));
      expect(screen.getByRole('textbox')).toBe(input);
      expect(form.checkValidity()).toBe(false);
    },
  );
});
