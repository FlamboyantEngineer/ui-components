import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeAll, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { CommentThread, type CommentThreadProps } from './comment-thread.js';
import { CommentThreadReply } from './comment-thread-reply.js';

const author = { name: 'Ana' };
const thread = (ids: string[], visibleReplies = 1) => (
  <CommentThread visibleReplies={visibleReplies}>
    {ids.map((id) => (
      <CommentThreadReply key={id} author={{ name: id }} text={id} onEdit={vi.fn()} />
    ))}
  </CommentThread>
);

beforeAll(() => {
  if (typeof Element.prototype.getAnimations !== 'function')
    Element.prototype.getAnimations = () => [];
});

describe('CommentThread updates', () => {
  it.each([['Ana', 'Ben', 'Cam'], ['Ben']].map((ids) => ({ ids })))(
    'UIC-COMMENT-THREAD-1.5 keeps the open keyed editor after the comments change to $ids',
    async ({ ids }) => {
      const user = userEvent.setup();
      const { rerender } = render(thread(['Ana', 'Ben']));
      await user.click(within(screen.getByRole('article', { name: 'Ben' })).getByRole('button'));
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
      const box = screen.getByRole('textbox');
      await user.type(box, ' revised');
      rerender(thread(ids));
      expect(screen.getByRole('textbox')).toBe(box);
      expect(box).toHaveValue('Ben revised');
      expect(box).toHaveFocus();
    },
  );

  it.each([
    [-1, 2],
    [1.5, 1],
    [Number.NaN, 0],
    [Infinity, 0],
  ])('UIC-COMMENT-THREAD-1.5 counts whole hidden replies for a limit of %s', (limit, hidden) => {
    render(thread(['Ana', 'Ben', 'Cam'], limit));
    expect(screen.getAllByRole('article')).toHaveLength(3 - hidden);
    if (hidden)
      expect(
        screen.getByRole('button', { name: new RegExp('Show ' + String(hidden) + ' more') }),
      ).toBeVisible();
    else expect(screen.queryByRole('button', { name: /Show/ })).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-1.19 keeps a draft when collapse capability changes', async () => {
    const user = userEvent.setup();
    const reply = { onSubmit: vi.fn() };
    const { rerender } = render(<CommentThread reply={reply} />);
    const box = screen.getByRole('textbox');
    await user.type(box, 'draft');
    rerender(<CommentThread isCollapsible reply={reply} />);
    expect(screen.getByRole('textbox')).toBe(box);
    rerender(<CommentThread reply={reply} />);
    expect(box).toHaveFocus();
    expect(box).toHaveValue('draft');
  });

  it('UIC-COMMENT-THREAD-1.4 retains the last controlled resolved state when released', () => {
    const { rerender, container } = render(<CommentThread isResolved />);
    rerender(<CommentThread defaultResolved={false} />);
    expect(container.firstChild).toHaveAttribute('data-resolved');
  });

  it('UIC-COMMENT-THREAD-1.4 leaves a declined controlled request uncommitted after release', async () => {
    const user = userEvent.setup();
    const task = deferred();
    const { rerender } = render(
      <CommentThread isResolved={false} onResolvedChange={() => task.promise} />,
    );
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    rerender(<CommentThread onResolvedChange={vi.fn()} />);
    await act(async () => task.resolve());
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeEnabled();
  });

  it('UIC-COMMENT-THREAD-1.4 shows a localized fallback for a failed resolve until retry', async () => {
    const user = userEvent.setup();
    const onResolvedChange = vi.fn().mockRejectedValueOnce(new Error('Private details'));
    render(
      <UiProvider messages={{ actionFailed: 'Please retry' }}>
        <CommentThread onResolvedChange={onResolvedChange} />
      </UiProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please retry');
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-1.2 configures and persists the built-in reply box', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const onChange = vi.fn();
    const reply = {
      onSubmit: vi.fn(),
      persistKey: 'draft',
      minRows: 1,
      actionsOnFocus: true,
      label: 'Discuss',
      placeholder: 'Say more',
      submitLabel: 'Send',
      onChange,
      defaultValue: 'Start',
    };
    const view = (
      <UiProvider storage={storage}>
        <CommentThread reply={reply}>
          <CommentThreadReply author={author} />
        </CommentThread>
      </UiProvider>
    );
    const { unmount } = render(view);
    const box = screen.getByRole('textbox', { name: 'Discuss' });
    expect(box).toHaveAttribute('placeholder', 'Say more');
    expect(box).toHaveAttribute('rows', '1');
    expect(screen.getByRole('button', { name: 'Send' })).toBeVisible();
    await user.type(box, ' here');
    expect(onChange).toHaveBeenLastCalledWith('Start here');
    unmount();
    render(view);
    expect(screen.getByRole('textbox')).toHaveValue('Start here');
  });

  it('UIC-COMMENT-THREAD-1.3 limits selection visibility to the supplied custom editor', () => {
    const composer = <input aria-label="Notes" />;
    expectTypeOf<{
      reply: { onSubmit: () => void };
      composer: typeof composer;
    }>().not.toExtend<CommentThreadProps>();
    const { rerender } = render(
      <CommentThread composer={composer} composerVisibility="selected" />,
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    rerender(<CommentThread isSelected composer={composer} composerVisibility="selected" />);
    expect(screen.getByRole('textbox', { name: 'Notes' })).toBeVisible();
  });
});
