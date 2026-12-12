import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { CommentThread } from './comment-thread.js';
import { CommentThreadReply } from './comment-thread-reply.js';

const people = [
  { name: 'Ana Lima', colorKey: 'ana' },
  { name: 'Ben Ode', colorKey: 'ben' },
];
const now = new Date().toISOString();

function replies(count: number) {
  return Array.from({ length: count }, (_, index) => (
    <CommentThreadReply
      key={index}
      author={people[index % 2] ?? requireDefined(people[0])}
      time={now}
      text={`Comment ${index + 1}`}
    />
  ));
}

function bodies(): string[] {
  return screen
    .getAllByRole('article')
    .map((article) => article.querySelector('.ui-comment-thread-reply__body')?.textContent ?? '');
}

const flags = () => screen.getAllByRole('listitem').map((item) => item.getAttribute('data-reply'));

describe('CommentThread', () => {
  it('UIC-COMMENT-THREAD-1.1 forwards ref to its root', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<CommentThread ref={ref} />);
    expect(ref.current).toBe(container.querySelector('.ui-comment-thread'));
  });

  it('UIC-COMMENT-THREAD-1.1 lists the comments under the quoted anchor', () => {
    const { container } = render(
      <CommentThread quote="the ripest fruit" reply={{ onSubmit: () => {} }}>
        {replies(3)}
      </CommentThread>,
    );
    const thread = screen.getByRole('group', { name: 'Comment thread' });
    expect(thread).toHaveClass('ui-comment-thread');
    expect(thread.querySelector('blockquote.ui-comment-thread__quote')).toHaveTextContent(
      'the ripest fruit',
    );
    const list = within(thread).getByRole('list');
    expect(list.tagName).toBe('OL');
    expect(list).toHaveClass('ui-comment-thread__comments');
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(bodies()).toEqual(['Comment 1', 'Comment 2', 'Comment 3']);
    expectHooksMatchSpec(container, 'COMMENT-THREAD', {
      slots: ['header', 'quote', 'comments', 'item', 'composer'],
    });
  });

  it('UIC-COMMENT-THREAD-1.2 replies through the default composer', async () => {
    const onReply = vi.fn();
    const { container, rerender } = render(
      <CommentThread reply={{ onSubmit: onReply }}>{replies(1)}</CommentThread>,
    );
    const composer = container.querySelector('.ui-comment-thread__composer');
    expect(composer?.firstElementChild).toHaveClass('ui-comment-composer');
    await userEvent.type(screen.getByRole('textbox', { name: 'Reply' }), 'Agreed');
    await userEvent.click(screen.getByRole('button', { name: 'Reply' }));
    expect(onReply).toHaveBeenCalledWith('Agreed');
    // An empty thread is a new one: its composer starts the discussion.
    rerender(<CommentThread quote="Bananas" reply={{ onSubmit: onReply }} />);
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Add a comment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comment' })).toBeInTheDocument();
    rerender(<CommentThread>{replies(1)}</CommentThread>);
    expect(container.querySelector('.ui-comment-thread__composer')).toBeNull();
    expect(container.querySelector('.ui-comment-thread__header')).toBeNull();
  });

  it('UIC-COMMENT-THREAD-1.2 reports a refused reply through onSubmitError and keeps it', async () => {
    const failure = new Error('Offline');
    const onReplyError = vi.fn();
    render(
      <CommentThread
        reply={{ onSubmit: () => Promise.reject(failure), onSubmitError: onReplyError }}
      >
        {replies(1)}
      </CommentThread>,
    );
    await userEvent.type(screen.getByRole('textbox', { name: 'Reply' }), 'Agreed');
    await userEvent.click(screen.getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(onReplyError).toHaveBeenCalledExactlyOnceWith(failure));
    expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveValue('Agreed');
  });

  it('UIC-COMMENT-THREAD-1.3 draws the caller composer in place of the default', () => {
    render(
      <CommentThread composer={<textarea aria-label="Rich reply" />}>{replies(1)}</CommentThread>,
    );
    const slot = screen.getByRole('textbox', { name: 'Rich reply' }).closest('fieldset');
    expect(slot).toHaveClass('ui-comment-thread__composer');
    expect(slot).toBeEnabled();
    expect(screen.queryByRole('textbox', { name: 'Reply' })).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.4 resolves and reopens the thread', async () => {
    const onResolvedChange = vi.fn();
    const { container } = render(
      <CommentThread onResolvedChange={onResolvedChange} reply={{ onSubmit: () => {} }}>
        {replies(2)}
      </CommentThread>,
    );
    const thread = htmlElement(container.querySelector('.ui-comment-thread'));
    await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(onResolvedChange).toHaveBeenLastCalledWith(true);
    expect(thread).toHaveAttribute('data-resolved', 'true');
    expect(thread.querySelector('.ui-comment-thread__status')).toHaveTextContent('Resolved');
    expect(thread.querySelector('.ui-comment-thread__composer')).not.toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Reply' })).not.toBeInTheDocument();
    expect(bodies()).toHaveLength(2);
    expectHooksMatchSpec(container, 'COMMENT-THREAD', { slots: ['status', 'resolve'] });
    await userEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(onResolvedChange).toHaveBeenLastCalledWith(false);
    expect(thread).not.toHaveAttribute('data-resolved');
    expect(screen.getByRole('textbox', { name: 'Reply' })).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.4 hands a throwing onResolvedChange to onResolvedChangeError', async () => {
    const user = userEvent.setup();
    const refused = new Error('Not allowed');
    const onResolvedChangeError = vi.fn();
    const { container } = render(
      <CommentThread
        onResolvedChange={() => {
          throw refused;
        }}
        onResolvedChangeError={onResolvedChangeError}
      >
        {replies(1)}
      </CommentThread>,
    );
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(onResolvedChangeError).toHaveBeenCalledWith(refused);
    expect(container.querySelector('.ui-comment-thread')).not.toHaveAttribute('data-resolved');
  });

  it('UIC-COMMENT-THREAD-1.4 holds Resolve pending until the returned promise settles', async () => {
    const user = userEvent.setup();
    const answers: { resolve: () => void; reject: (error: Error) => void }[] = [];
    const onResolvedChange = vi.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          answers.push({ resolve, reject });
        }),
    );
    const onResolvedChangeError = vi.fn();
    const { container } = render(
      <CommentThread
        onResolvedChange={onResolvedChange}
        onResolvedChangeError={onResolvedChangeError}
      >
        {replies(1)}
      </CommentThread>,
    );
    const thread = htmlElement(container.querySelector('.ui-comment-thread'));
    const resolve = screen.getByRole('button', { name: 'Resolve' });
    await user.click(resolve);
    expect(resolve).toHaveAttribute('data-pending', 'true');
    expect(thread).not.toHaveAttribute('data-resolved');
    await user.click(resolve);
    expect(onResolvedChange).toHaveBeenCalledTimes(1);
    const offline = new Error('offline');
    await act(async () => answers[0]?.reject(offline));
    expect(onResolvedChangeError).toHaveBeenCalledWith(offline);
    expect(resolve).not.toHaveAttribute('data-pending');
    expect(thread).not.toHaveAttribute('data-resolved');
    await user.click(resolve);
    await act(async () => answers[1]?.resolve());
    expect(thread).toHaveAttribute('data-resolved', 'true');
    expect(screen.getByRole('button', { name: 'Reopen' })).not.toHaveAttribute('data-pending');
  });

  it('UIC-COMMENT-THREAD-1.11 shows the Resolved chip icon-only, named and not a button', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <CommentThread defaultResolved statusIconOnly isReadOnly>
        {replies(1)}
      </CommentThread>,
    );
    const chip = screen.getByRole('img', { name: 'Resolved' });
    expect(chip).toHaveClass('ui-comment-thread__status');
    expect(chip).toHaveAttribute('data-icon-only', 'true');
    expect(chip.querySelector('.ui-badge__label')).toBeEmptyDOMElement();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'COMMENT-THREAD', { slots: ['status'] });
    await user.tab();
    expect(chip).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Resolved');
  });

  it('UIC-COMMENT-THREAD-1.11 keeps the chip and the resolve button presentations apart', () => {
    render(
      <CommentThread defaultResolved resolveIconOnly onResolvedChange={() => {}}>
        {replies(1)}
      </CommentThread>,
    );
    expect(screen.queryByRole('img', { name: 'Resolved' })).not.toBeInTheDocument();
    expect(document.querySelector('.ui-comment-thread__status')).toHaveTextContent('Resolved');
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.4 follows a controlled resolved state', async () => {
    function Controlled() {
      const [isResolved, setIsResolved] = useState(true);
      return (
        <CommentThread isResolved={isResolved} onResolvedChange={setIsResolved}>
          {replies(1)}
        </CommentThread>
      );
    }
    render(<Controlled />);
    expect(screen.getByText('Resolved')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(screen.queryByText('Resolved')).not.toBeInTheDocument();
    render(<CommentThread defaultResolved>{replies(1)}</CommentThread>);
    expect(screen.getByText('Resolved')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Resolve|Reopen/ })).toHaveLength(1);
  });

  it('UIC-COMMENT-THREAD-1.5 hides the middle replies of a long thread until revealed', async () => {
    const { container } = render(<CommentThread visibleReplies={2}>{replies(6)}</CommentThread>);
    expect(bodies()).toEqual(['Comment 1', 'Comment 5', 'Comment 6']);
    const more = screen.getByRole('button', { name: 'Show 3 more replies' });
    expect(more.parentElement).toHaveClass('ui-comment-thread__more');
    expectHooksMatchSpec(container, 'COMMENT-THREAD', { slots: ['more', 'show-more'] });
    await userEvent.click(more);
    expect(bodies()).toEqual([
      'Comment 1',
      'Comment 2',
      'Comment 3',
      'Comment 4',
      'Comment 5',
      'Comment 6',
    ]);
    expect(screen.queryByRole('button', { name: /more repl/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[1]).toHaveFocus();
  });

  it('UIC-COMMENT-THREAD-1.5 shows short threads whole', () => {
    render(<CommentThread visibleReplies={2}>{replies(3)}</CommentThread>);
    expect(bodies()).toHaveLength(3);
    render(<CommentThread visibleReplies={0}>{replies(2)}</CommentThread>);
    expect(screen.getByRole('button', { name: 'Show 1 more reply' })).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.6 is read-only without composer and resolve', () => {
    const { container } = render(
      <CommentThread
        isReadOnly
        reply={{ onSubmit: () => {} }}
        onResolvedChange={() => {}}
        isSelected
      >
        {replies(1)}
      </CommentThread>,
    );
    const thread = container.querySelector('.ui-comment-thread');
    expect(thread).toHaveAttribute('data-readonly', 'true');
    expect(thread).toHaveAttribute('data-selected', 'true');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.7 reports an error under the comments', () => {
    const { container } = render(
      <CommentThread error="The reply could not be posted." reply={{ onSubmit: () => {} }}>
        {replies(1)}
      </CommentThread>,
    );
    const error = screen.getByRole('alert');
    expect(error).toHaveTextContent('The reply could not be posted.');
    expect(error.closest('.ui-comment-thread__error')).toHaveClass('ui-inline-error');
    expectHooksMatchSpec(container, 'COMMENT-THREAD', { slots: ['error'] });
  });

  it('UIC-COMMENT-THREAD-1.8 takes its name from the caller and the provider', () => {
    const { container, rerender } = render(
      <UiProvider messages={{ commentThread: 'Fil de discussion' }}>
        <CommentThread>{replies(1)}</CommentThread>
      </UiProvider>,
    );
    expect(screen.getByRole('group', { name: 'Fil de discussion' })).toBeInTheDocument();
    rerender(
      <CommentThread aria-label="Thread on Report.pdf" className="extra" id="t1" data-test="t">
        {replies(1)}
      </CommentThread>,
    );
    const thread = screen.getByRole('group', { name: 'Thread on Report.pdf' });
    expect(thread).toHaveClass('ui-comment-thread', 'extra');
    expect(thread).toHaveAttribute('id', 't1');
    expect(thread).toHaveAttribute('data-test', 't');
    expectHooksMatchSpec(container, 'COMMENT-THREAD', { callerAttributes: ['data-test'] });
  });

  it('UIC-COMMENT-THREAD-1.4 shows Resolve and Reopen as named icon buttons with a tooltip', async () => {
    const user = userEvent.setup();
    const onResolvedChange = vi.fn();
    render(
      <CommentThread resolveIconOnly onResolvedChange={onResolvedChange}>
        {replies(1)}
      </CommentThread>,
    );
    const resolve = screen.getByRole('button', { name: 'Resolve' });
    expect(resolve).toHaveAttribute('data-content', 'icon');
    expect(resolve).not.toHaveTextContent('Resolve');
    await user.tab();
    expect(resolve).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Resolve');
    await user.click(resolve);
    expect(onResolvedChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('button', { name: 'Reopen' })).toHaveAttribute('data-content', 'icon');
  });

  it('UIC-COMMENT-THREAD-1.10 marks every reply, shown or revealed, and indents them on request', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <CommentThread visibleReplies={1}>{replies(4)}</CommentThread>,
    );
    const root = requireDefined(container.querySelector('.ui-comment-thread'));
    expect(root).not.toHaveAttribute('data-indent-replies');
    rerender(
      <CommentThread visibleReplies={1} indentReplies>
        {replies(4)}
      </CommentThread>,
    );
    expect(root).toHaveAttribute('data-indent-replies', 'true');
    expect(flags()).toEqual([null, 'true', 'true']);
    await user.click(screen.getByRole('button', { name: 'Show 2 more replies' }));
    expect(flags()).toEqual([null, 'true', 'true', 'true']);
    expectHooksMatchSpec(container, 'COMMENT-THREAD');
  });
});
