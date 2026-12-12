import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { LinkGlyph } from '../../core/glyphs.js';
import { CommentThread } from './comment-thread.js';
import { CommentThreadReply } from './comment-thread-reply.js';

const ana = { name: 'Ana Lima', colorKey: 'ana' };
const copyLink = [{ id: 'copy-link', label: 'Copy link', icon: LinkGlyph }];

const moreActions = () => screen.getByRole('button', { name: 'More actions' });

function threadWithPin(isDisabled: boolean, onAction: () => void) {
  return (
    <CommentThread firstInMenu>
      <CommentThreadReply
        author={ana}
        time={null}
        text="Opening"
        menuItems={[{ id: 'pin', label: 'Pin', isDisabled, onAction }]}
      />
    </CommentThread>
  );
}

function controlledThread(isExpanded: boolean, onExpandedChange?: (expanded: boolean) => void) {
  return (
    <>
      <CommentThread
        firstInMenu
        isCollapsible
        isExpanded={isExpanded}
        onExpandedChange={onExpandedChange}
      >
        <CommentThreadReply author={ana} time={null} text="Opening" onEdit={() => {}} />
      </CommentThread>
      <button type="button">Elsewhere</button>
    </>
  );
}

async function chooseAction(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(moreActions());
  await user.click(await screen.findByRole('menuitem', { name }));
}

async function menuLabels(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'More actions' }));
  const menu = await screen.findByRole('menu');
  return within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent);
}

describe('CommentThread header', () => {
  it('UIC-COMMENT-THREAD-1.14 draws the caller controls and a close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container } = render(
      <CommentThread
        headerActions={<button type="button">Accept</button>}
        onClose={onClose}
        menuItems={copyLink}
        author={ana}
        time={null}
      />,
    );
    const header = container.querySelector('.ui-comment-thread__header');
    expect(within(htmlElement(header)).getByRole('button', { name: 'Accept' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expectHooksMatchSpec(container, 'COMMENT-THREAD', {
      slots: ['header', 'author', 'header-actions', 'menu', 'close'],
    });
  });

  it('UIC-COMMENT-THREAD-1.15 offers its menu while resolved and read-only', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <CommentThread isReadOnly defaultResolved menuItems={copyLink} onAction={onAction}>
        <CommentThreadReply author={ana} time={null} text="Opening" onEdit={() => {}} />
      </CommentThread>,
    );
    expect(await menuLabels(user)).toEqual(['Copy link']);
    await user.click(screen.getByRole('menuitem', { name: 'Copy link' }));
    expect(onAction).toHaveBeenCalledWith('copy-link');
  });

  it('UIC-COMMENT-THREAD-1.15 moves the opening comment menu into the header with firstInMenu', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onCommentAction = vi.fn();
    render(
      <CommentThread firstInMenu menuItems={copyLink} onAction={() => {}}>
        <CommentThreadReply
          author={ana}
          time={null}
          text="Opening"
          menuItems={[{ id: 'pin', label: 'Pin' }]}
          onAction={onCommentAction}
          onEdit={() => {}}
          onDelete={onDelete}
        />
        <CommentThreadReply author={ana} time={null} text="Reply" onEdit={() => {}} />
      </CommentThread>,
    );
    expect(screen.getAllByRole('button', { name: 'Comment actions' })).toHaveLength(1);
    expect(await menuLabels(user)).toEqual(['Edit', 'Delete', 'Pin', 'Copy link']);
    await user.click(screen.getByRole('menuitem', { name: 'Pin' }));
    expect(onCommentAction).toHaveBeenCalledWith('pin');
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('textbox', { name: 'Edit comment' })).toHaveValue('Opening');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(moreActions()).toHaveFocus());
    await user.click(moreActions());
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('UIC-COMMENT-THREAD-1.15 refreshes a moved item even when its id and label stay the same', async () => {
    const user = userEvent.setup();
    const earlier = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(threadWithPin(false, earlier));
    rerender(threadWithPin(true, earlier));
    await user.click(moreActions());
    expect(await screen.findByRole('menuitem', { name: 'Pin' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    rerender(threadWithPin(false, latest));
    await user.click(screen.getByRole('menuitem', { name: 'Pin' }));
    expect(latest).toHaveBeenCalledOnce();
    expect(earlier).not.toHaveBeenCalled();
  });

  it('UIC-COMMENT-THREAD-1.15 routes shared keys and nested actions to their own menu', async () => {
    const user = userEvent.setup();
    const onThread = vi.fn();
    const onReplyAction = vi.fn();
    const onEdit = vi.fn();
    render(
      <CommentThread
        firstInMenu
        menuItems={[
          { id: 1, label: 'Pin thread' },
          { id: 'ui-comment-thread-reopen', label: 'Open link' },
        ]}
        onAction={onThread}
      >
        <CommentThreadReply
          author={ana}
          time={null}
          text="Opening"
          onEdit={onEdit}
          onAction={onReplyAction}
          menuItems={[
            { type: 'section', id: 'local', items: [{ id: 1, label: 'Pin comment' }] },
            { id: 'edit', label: 'Edit tag' },
            { id: 'sub', label: 'Tools', items: [{ id: 'delete', label: 'Remove tag' }] },
          ]}
        />
      </CommentThread>,
    );
    await chooseAction(user, 'Pin thread');
    await chooseAction(user, 'Open link');
    await chooseAction(user, 'Pin comment');
    await chooseAction(user, 'Edit tag');
    await chooseAction(user, 'Tools');
    await user.click(await screen.findByRole('menuitem', { name: 'Remove tag' }));
    expect(onThread.mock.calls).toEqual([[1], ['ui-comment-thread-reopen']]);
    expect(onReplyAction.mock.calls).toEqual([[1], ['edit'], ['delete']]);
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.15 preserves key types in a moved section’s selection', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <CommentThread firstInMenu>
        <CommentThreadReply
          author={ana}
          time={null}
          text="Opening"
          menuItems={[
            {
              type: 'section',
              id: 'choices',
              selectionMode: 'multiple',
              selectedKeys: ['1'],
              onSelectionChange,
              items: [
                { id: 1, label: 'Number' },
                { id: '1', label: 'Text' },
              ],
            },
          ]}
        />
      </CommentThread>,
    );
    await user.click(moreActions());
    expect(await screen.findByRole('menuitemcheckbox', { name: 'Text' })).toBeChecked();
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Number' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['1', 1]));
  });

  it('UIC-COMMENT-THREAD-1.15 UIC-COMMENT-THREAD-1.19 waits for controlled expansion before editing', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { rerender } = render(controlledThread(false, onExpandedChange));
    await chooseAction(user, 'Edit');
    expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(screen.queryByRole('textbox', { hidden: true })).not.toBeInTheDocument();
    rerender(controlledThread(true, onExpandedChange));
    const editor = await screen.findByRole('textbox', { name: 'Edit comment' });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(moreActions()).toHaveFocus());
  });

  it('UIC-COMMENT-THREAD-1.19 cancels delayed Edit when focus moved away before expansion', async () => {
    const user = userEvent.setup();
    const { rerender } = render(controlledThread(false));
    await chooseAction(user, 'Edit');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    rerender(controlledThread(true));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it('UIC-COMMENT-THREAD-1.15 UIC-COMMENT-THREAD-1.19 expands for Edit, leaving other actions collapsed', async () => {
    const user = userEvent.setup();
    render(
      <CommentThread firstInMenu isCollapsible defaultExpanded={false} menuItems={copyLink}>
        <CommentThreadReply author={ana} time={null} text="Opening" onEdit={() => {}} />
      </CommentThread>,
    );
    await chooseAction(user, 'Copy link');
    expect(screen.getByRole('button', { name: 'Expand' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await chooseAction(user, 'Edit');
    const editor = await screen.findByRole('textbox', { name: 'Edit comment' });
    await waitFor(() => expect(editor).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Collapse' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('UIC-COMMENT-THREAD-1.16 returns focus to Resolve when Reopen was the only menu item', async () => {
    const user = userEvent.setup();
    render(<CommentThread defaultResolved resolveInMenu onResolvedChange={() => {}} />);
    await chooseAction(user, 'Reopen');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Resolve' })).toHaveFocus());
  });

  it('UIC-COMMENT-THREAD-1.16 marks Reopen pending and respects focus moved elsewhere', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const onResolvedChange = vi.fn(() => task.promise);
    render(
      <>
        <CommentThread defaultResolved resolveInMenu onResolvedChange={onResolvedChange} />
        <button type="button">Elsewhere</button>
      </>,
    );
    await chooseAction(user, 'Reopen');
    await user.click(moreActions());
    expect(await screen.findByRole('menuitem', { name: 'Reopen' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    await user.click(elsewhere);
    await act(async () => task.resolve());
    expect(onResolvedChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(elsewhere).toHaveFocus();
  });

  it('UIC-COMMENT-THREAD-1.19 leaves interactive content in the quote in control of its clicks', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(
      <CommentThread
        isCollapsible
        onExpandedChange={onExpandedChange}
        quote={
          <>
            <label>
              <input type="checkbox" />
              Important
            </label>
            <details>
              <summary>Details</summary>More
            </details>
            <span contentEditable aria-label="Notes" role="textbox" />
          </>
        }
      />,
    );
    await user.click(screen.getByText('Important'));
    expect(screen.getByRole('checkbox')).toBeChecked();
    await user.click(screen.getByText('Details'));
    await user.click(screen.getByRole('textbox', { name: 'Notes' }));
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('UIC-COMMENT-THREAD-1.16 shows Reopen in the menu while resolved, with resolveInMenu', async () => {
    const user = userEvent.setup();
    const onResolvedChange = vi.fn();
    render(
      <CommentThread
        resolveInMenu
        defaultResolved
        onResolvedChange={onResolvedChange}
        menuItems={copyLink}
        onAction={() => {}}
      >
        <CommentThreadReply author={ana} time={null} text="Opening" />
      </CommentThread>,
    );
    expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();
    expect(await menuLabels(user)).toEqual(['Reopen', 'Copy link']);
    await user.click(screen.getByRole('menuitem', { name: 'Reopen' }));
    expect(onResolvedChange).toHaveBeenCalledWith(false);
    expect(await screen.findByRole('button', { name: 'Resolve' })).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.16 moves focus to the header menu when Resolve moves into it', async () => {
    const user = userEvent.setup();
    render(
      <CommentThread
        resolveInMenu
        onResolvedChange={() => {}}
        menuItems={copyLink}
        onAction={() => {}}
      >
        <CommentThreadReply author={ana} time={null} text="Opening" />
      </CommentThread>,
    );
    screen.getByRole('button', { name: 'Resolve' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions' })).toHaveFocus();
  });

  it('UIC-COMMENT-THREAD-1.17 shows the author of a thread with no comments yet', () => {
    const { container, rerender } = render(<CommentThread author={ana} time={null} />);
    expect(container.querySelector('.ui-comment-thread__author')).toHaveTextContent('Ana Lima');
    expect(container.querySelector('.ui-comment-thread__author')).not.toHaveTextContent(
      'Unknown time',
    );
    rerender(
      <CommentThread author={ana} time={null}>
        <CommentThreadReply author={ana} time={null} text="First" />
      </CommentThread>,
    );
    expect(container.querySelector('.ui-comment-thread__author')).toBeNull();
  });

  it('UIC-COMMENT-THREAD-1.18 hides the composer, kept mounted, until the thread is selected', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <CommentThread isSelected reply={{ onSubmit: () => {}, visibility: 'selected' }} />,
    );
    await user.type(screen.getByRole('textbox', { name: 'Add a comment' }), 'Kept');
    rerender(
      <CommentThread isSelected={false} reply={{ onSubmit: () => {}, visibility: 'selected' }} />,
    );
    const slot = container.querySelector('.ui-comment-thread__composer');
    expect(slot).toHaveAttribute('hidden');
    rerender(<CommentThread isSelected reply={{ onSubmit: () => {}, visibility: 'selected' }} />);
    expect(screen.getByRole('textbox', { name: 'Add a comment' })).toHaveValue('Kept');
  });
});
