import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { pastedText } from '../../../../test/data-transfer.js';
import { deferred } from '../../../../test/deferred.js';
import { installEditorDom } from '../../../../test/rich-text-fixtures.js';
import { UiProvider } from '../../../core/provider.js';
import { createMemoryStorage } from '../../../core/storage.js';
import { CommentComposer } from '../comment-composer.js';
import {
  type CommentMentionOptions,
  type MentionCandidate,
  parseMentions,
} from '../comment-mentions.js';
import { createCommentMentions } from './create-comment-mentions.js';

installEditorDom();

const person = { id: '7', name: 'Ann' };
const group = { id: '7', name: 'Team', kind: 'group' };
const box = () => screen.getByRole('textbox', { name: 'Add a comment' });

function renderMentions(options: Partial<CommentMentionOptions> = {}) {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const mentions = createCommentMentions({
    search: () => Promise.resolve([person, group]),
    ...options,
  });
  render(<CommentComposer mentions={mentions} onSubmit={onSubmit} />);
  return { user, onSubmit };
}

describe('Comment mention suggestions', () => {
  it('UIC-COMMENT-COMPOSER-2.1 reruns the current query when the source changes and ignores a late answer', async () => {
    const user = userEvent.setup();
    const first = deferred<MentionCandidate[]>();
    const search = vi.fn<CommentMentionOptions['search']>(() => first.promise);
    const mentions = createCommentMentions({ search });
    const next = createCommentMentions({ search: () => Promise.resolve([group]) });
    const onSubmit = vi.fn();
    const { rerender } = render(<CommentComposer mentions={mentions} onSubmit={onSubmit} />);
    await user.click(box());
    await user.keyboard('@a');
    const signal = search.mock.calls.at(-1)?.[1];
    expect(signal?.aborted).toBe(false);
    rerender(<CommentComposer mentions={next} onSubmit={onSubmit} />);
    expect(signal?.aborted).toBe(true);
    expect(await screen.findByRole('option', { name: 'Team' })).toBeVisible();
    await act(async () => first.resolve([person]));
    expect(screen.queryByRole('option', { name: 'Ann' })).not.toBeInTheDocument();
    expect(box()).toHaveFocus();
    await user.keyboard('{Tab}{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith('@group[Team](7) ');
  });

  it('UIC-COMMENT-COMPOSER-2.1 UIC-COMMENT-COMPOSER-2.4 lets a person and a group share an id', async () => {
    const { user, onSubmit } = renderMentions();
    await user.click(box());
    await user.keyboard('@');
    const team = await screen.findByRole('option', { name: 'Team' });
    expect(team.id).not.toBe(screen.getByRole('option', { name: 'Ann' }).id);
    await user.keyboard('{ArrowDown}');
    expect(box()).toHaveAttribute('aria-activedescendant', team.id);
    await user.click(team);
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith('@group[Team](7) ');
  });

  it('UIC-COMMENT-COMPOSER-2.4 skips unsupported candidates while keeping valid choices', async () => {
    const { user, onSubmit } = renderMentions({
      search: () =>
        Promise.resolve([
          { id: '1', kind: 'Bad Kind', name: 'One' },
          { id: 'blank-name', name: '   ' },
          { id: '', name: 'No id' },
          { id: '2', name: 'x'.repeat(257) },
          person,
          { id: '3'.repeat(257), name: 'Three' },
          { id: '4', name: 'Multiple\nlines' },
        ]),
    });
    await user.click(box());
    await user.keyboard('@');
    expect(await screen.findAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith('@[Ann](7) ');
  });

  it.each(['Control', 'Meta'])(
    'UIC-COMMENT-COMPOSER-2.2 submits the literal query on %s+Enter with a visible option',
    async (key) => {
      const { user, onSubmit } = renderMentions();
      await user.click(box());
      await user.keyboard('Ask @a');
      await screen.findByRole('option', { name: 'Ann' });
      await user.keyboard(`{${key}>}{Enter}{/${key}}`);
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Ask @a');
    },
  );

  it.each([
    ['pending', 'Loading'],
    ['empty', 'No results'],
    ['failed', 'The action could not be completed.'],
    ['dismissed', 'Ann'],
  ] as const)(
    'UIC-COMMENT-COMPOSER-2.2 tabs away while the suggestion list is %s',
    async (status, notice) => {
      const { user } = renderMentions({
        search: () => {
          if (status === 'pending') return new Promise(() => {});
          if (status === 'failed') return Promise.reject(new Error('Offline'));
          return Promise.resolve(status === 'empty' ? [] : [person]);
        },
      });
      await user.click(box());
      await user.keyboard('@');
      await screen.findByText(notice);
      if (status === 'dismissed') await user.keyboard('{Escape}');
      await user.tab();
      expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
      expect(box()).toHaveTextContent('@');
    },
  );
});

describe('Comment mention drafts', () => {
  it('UIC-COMMENT-COMPOSER-2.3 resets undo, selection and suggestions when the draft key changes', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage({ a: '"Private"', b: '"@"' });
    const search = vi.fn<CommentMentionOptions['search']>(() => new Promise(() => {}));
    const mentions = createCommentMentions({ search });
    const composer = (persistKey: string) => (
      <UiProvider storage={storage}>
        <CommentComposer mentions={mentions} persistKey={persistKey} onSubmit={vi.fn()} />
      </UiProvider>
    );
    const { rerender } = render(composer('a'));
    await user.click(box());
    await user.keyboard('{Control>}a{/Control}@');
    const signal = search.mock.calls.at(-1)?.[1];
    expect(signal?.aborted).toBe(false);
    rerender(composer('b'));
    expect(signal?.aborted).toBe(true);
    expect(search.mock.calls.at(-1)?.[1].aborted).toBe(false);
    await user.keyboard('{Control>}z{/Control}');
    expect(box()).toHaveTextContent(/^@$/);
    await user.keyboard('{ArrowLeft}');
    rerender(composer('a'));
    await user.keyboard('a');
    expect(box()).toHaveTextContent(/^@a$/);
  });

  it('UIC-COMMENT-COMPOSER-2.3 restarts the search when storage or control of a keyed draft changes', async () => {
    const user = userEvent.setup();
    const search = vi.fn<CommentMentionOptions['search']>(() => new Promise(() => {}));
    const mentions = createCommentMentions({ search });
    const first = createMemoryStorage({ reply: '"@"' });
    const second = createMemoryStorage({ reply: '"@"' });
    const composer = (storage: typeof first, value?: string) => (
      <UiProvider storage={storage}>
        <CommentComposer mentions={mentions} persistKey="reply" value={value} onSubmit={vi.fn()} />
      </UiProvider>
    );
    const { rerender } = render(composer(first));
    await user.tab();
    for (const next of [composer(second), composer(second, '@'), composer(second)]) {
      const signal = search.mock.calls.at(-1)?.[1];
      expect(signal?.aborted).toBe(false);
      rerender(next);
      expect(signal?.aborted).toBe(true);
      expect(search.mock.calls.at(-1)?.[1].aborted).toBe(false);
    }
  });

  it('UIC-COMMENT-COMPOSER-2.5 recognizes tokens during typing and ordinary paste, respecting escapes', async () => {
    const { user, onSubmit } = renderMentions({ resolvePaste: () => null });
    await user.click(box());
    await user.keyboard('@[[Ann](7)');
    expect(box().querySelector('.ui-message-composer__pill')).toHaveTextContent('Ann');
    const literal = String.raw`\@[Literal](7)`;
    await user.paste(pastedText(` @group[Team](7) ${literal}`));
    expect(box().querySelectorAll('.ui-message-composer__pill')).toHaveLength(2);
    expect(box()).toHaveTextContent(literal);
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith(`@[Ann](7) @group[Team](7) ${literal}`);
  });

  it('UIC-COMMENT-COMPOSER-2.6 parses each edit just once after activating a deferred field', async () => {
    const user = userEvent.setup();
    const parse = vi.fn(parseMentions);
    const mentions = createCommentMentions({ search: () => Promise.resolve([]), parse });
    render(<CommentComposer deferMentions mentions={mentions} onSubmit={vi.fn()} />);
    await user.click(box());
    await waitFor(() => expect(box()).toHaveFocus());
    parse.mockClear();
    await user.keyboard('A');
    expect(parse).toHaveBeenCalledExactlyOnceWith('A');
  });
});
