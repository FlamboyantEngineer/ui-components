import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { requireDefined } from '../../utils/require-defined.js';
import { CommentText } from './comment-text.js';
import { CommentThread, type CommentThreadProps } from './comment-thread.js';
import { CommentThreadReply } from './comment-thread-reply.js';

const ana = { name: 'Ana Lima', colorKey: 'ana' };
const quote = 'Ship the samples by Friday';

type ThreadProps = Omit<CommentThreadProps, 'children' | 'composer' | 'composerVisibility'>;

function Thread(props: ThreadProps) {
  return (
    <CommentThread quote={quote} aria-label="Samples" reply={{ onSubmit: vi.fn() }} {...props}>
      <CommentThreadReply author={ana} time={null} text="Pears are in." />
    </CommentThread>
  );
}

const toggle = () => screen.getByRole('button', { name: /^(Collapse|Expand)$/ });
const comment = () => screen.queryByText('Pears are in.');
const replyBox = () => screen.queryByRole('textbox', { name: 'Reply' });
const thread = () => screen.getByRole('group', { name: 'Samples' });

describe('CommentThread collapse', () => {
  it('UIC-COMMENT-THREAD-1.19 keeps the body and omits the toggle without isCollapsible', () => {
    const { container } = render(<Thread />);
    expect(screen.queryByRole('button', { name: /^(Collapse|Expand)$/ })).not.toBeInTheDocument();
    expect(container.querySelector('.ui-comment-thread__body')).toBeVisible();
    expect(container.querySelector('.ui-comment-thread__quote')).not.toHaveAttribute(
      'data-toggles',
    );
    expect(thread()).not.toHaveAttribute('data-collapsed');
    expect(comment()).toBeVisible();
    expect(replyBox()).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-1.19 collapses and expands from the keyboard, keeping the header', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { container } = render(<Thread isCollapsible onExpandedChange={onExpandedChange} />);
    const body = requireDefined(container.querySelector('.ui-comment-thread__body'));
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(toggle()).toHaveAttribute('aria-controls', body.id);
    await user.tab();
    expect(toggle()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onExpandedChange).toHaveBeenLastCalledWith(false);
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(toggle()).toHaveAccessibleName('Expand');
    expect(body).not.toBeVisible();
    expect(thread()).toHaveAttribute('data-collapsed', 'true');
    expect(screen.getByText(quote)).toBeVisible();
    await user.keyboard(' ');
    expect(onExpandedChange).toHaveBeenLastCalledWith(true);
    expect(comment()).toBeVisible();
    expect(replyBox()).toBeVisible();
    expectHooksMatchSpec(container, 'COMMENT-THREAD', {
      slots: ['header', 'expand', 'quote', 'body', 'comments', 'item', 'composer'],
    });
  });

  it('UIC-COMMENT-THREAD-1.19 toggles on a click on the quote but follows its links', async () => {
    const user = userEvent.setup();
    const onFollow = vi.fn((event: MouseEvent) => event.preventDefault());
    render(
      <Thread
        isCollapsible
        quote={
          <CommentText
            format="markdown-inline"
            text="Ship **samples**, see [the list](https://example.com/list)"
          />
        }
      />,
    );
    const link = screen.getByRole('link', { name: /the list/ });
    link.addEventListener('click', onFollow);
    await user.click(link);
    expect(onFollow).toHaveBeenCalledTimes(1);
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByText('samples'));
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(comment()).not.toBeVisible();
    await user.click(screen.getByText('samples'));
    expect(comment()).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-1.19 keeps resolve, reopen and the menu apart from the expansion', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <Thread
        isCollapsible
        defaultExpanded={false}
        onResolvedChange={vi.fn()}
        menuItems={[{ id: 'copy', label: 'Copy link' }]}
        onAction={onAction}
      />,
    );
    expect(comment()).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reopen' }));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Copy link' }));
    expect(onAction).toHaveBeenCalledWith('copy');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-COMMENT-THREAD-1.19 leaves the thread open when a mention preview handles a click', async () => {
    const user = userEvent.setup();
    const assign = vi.fn();
    render(
      <Thread
        isCollapsible
        quote={
          <CommentText
            text="Deliver to @[Jon Berg](jon)"
            renderCard={() => (
              <button type="button" onClick={assign}>
                Assign delivery
              </button>
            )}
          />
        }
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Jon Berg' }));
    await user.click(await screen.findByRole('button', { name: 'Assign delivery' }));
    expect(assign).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(comment()).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-1.19 follows a controlled isExpanded', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const { rerender } = render(
      <Thread isCollapsible isExpanded={false} onExpandedChange={onExpandedChange} />,
    );
    await user.click(toggle());
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    expect(comment()).not.toBeVisible();
    rerender(<Thread isCollapsible isExpanded onExpandedChange={onExpandedChange} />);
    expect(comment()).toBeVisible();
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-COMMENT-THREAD-1.19 keeps an unsent draft and a pending reply across toggles', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const onReply = vi.fn(() => task.promise);
    render(<Thread isCollapsible reply={{ onSubmit: onReply }} />);
    await user.type(requireDefined(replyBox()), 'Unsent');
    await user.click(toggle());
    await user.click(toggle());
    expect(replyBox()).toHaveValue('Unsent');
    await user.type(requireDefined(replyBox()), ' reply{Control>}{Enter}{/Control}');
    expect(onReply).toHaveBeenCalledWith('Unsent reply');
    await user.click(toggle());
    await user.click(toggle());
    expect(screen.getByRole('button', { name: /Reply/ })).toHaveAttribute('aria-disabled', 'true');
    await act(async () => task.resolve());
    expect(replyBox()).toHaveValue('');
  });

  it('UIC-COMMENT-THREAD-1.19 expands a collapsed thread when it becomes selected', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Thread isCollapsible defaultExpanded={false} />);
    expect(comment()).not.toBeVisible();
    rerender(<Thread isCollapsible defaultExpanded={false} isSelected />);
    expect(comment()).toBeVisible();
    await user.click(toggle());
    expect(comment()).not.toBeVisible();

    const onExpandedChange = vi.fn();
    rerender(<Thread isCollapsible isExpanded={false} onExpandedChange={onExpandedChange} />);
    rerender(
      <Thread isCollapsible isExpanded={false} onExpandedChange={onExpandedChange} isSelected />,
    );
    expect(onExpandedChange).toHaveBeenCalledWith(true);
  });
});
