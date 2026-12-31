import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { pastedText } from '../../../../test/data-transfer.js';
import { installEditorDom } from '../../../../test/rich-text-fixtures.js';
import { pause } from '../../../../test/timers.js';
import { requireDefined } from '../../../utils/require-defined.js';
import { CommentComposer } from '../comment-composer.js';
import type { CommentMentionOptions } from '../comment-mentions.js';
import { createCommentMentions } from './create-comment-mentions.js';

installEditorDom();

const box = () => screen.getByRole('textbox', { name: 'Add a comment' });
const pills = () => box().querySelectorAll('.ui-message-composer__pill');

function renderDraft(defaultValue: string, options: Partial<CommentMentionOptions> = {}) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  const search = vi.fn(() => Promise.resolve([{ id: '7', name: 'Ana' }]));
  const mentions = createCommentMentions({ search, ...options });
  render(
    <CommentComposer
      mentions={mentions}
      defaultValue={defaultValue}
      onChange={onChange}
      onSubmit={onSubmit}
    />,
  );
  return { user, onChange, onSubmit, search };
}

describe('Comment mention editing', () => {
  it('UIC-COMMENT-COMPOSER-2.3 preserves typed and stored Markdown source without shortcuts', async () => {
    const source = '````js\ncode\n````\nHello';
    const { user, onSubmit } = renderDraft(source);
    await user.tab();
    await user.keyboard('!{Enter}```js{Control>}bi{/Control}');
    expect(box().querySelector('pre')).toBeNull();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledWith(source + '!\n```js');
  });

  it('UIC-COMMENT-COMPOSER-2.3 restores a pasted token and its source with undo and redo', async () => {
    const { user, onChange } = renderDraft('');
    await user.tab();
    await user.keyboard('Ask ');
    await user.paste(pastedText('@[Ana](7)'));
    expect(pills()).toHaveLength(1);
    await user.keyboard('{Control>}z{/Control}');
    expect(onChange).toHaveBeenLastCalledWith('Ask ');
    expect(pills()).toHaveLength(0);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(onChange).toHaveBeenLastCalledWith('Ask @[Ana](7)');
    expect(pills()).toHaveLength(1);
  });

  it('UIC-COMMENT-COMPOSER-2.3 keeps undo when a custom parser supplies an updated name', async () => {
    const { user, onChange } = renderDraft('Ask ', {
      serialize: () => '<7>',
      parse: (text) =>
        text
          .split(/(<7>)/)
          .map((part) =>
            part === '<7>'
              ? { kind: 'mention', text: part, id: '7', name: 'Ana Lopez' }
              : { kind: 'text', text: part },
          ),
    });
    await user.tab();
    await user.keyboard('@a');
    await screen.findByRole('option', { name: 'Ana' });
    await user.keyboard('{Enter}');
    expect(box()).toHaveTextContent('Ana Lopez');
    await user.keyboard('{Control>}z{/Control}');
    expect(pills()).toHaveLength(0);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(onChange).toHaveBeenLastCalledWith('Ask <7> ');
    expect(box()).toHaveTextContent('Ana Lopez');
  });

  it('UIC-COMMENT-COMPOSER-2.3 keeps a collapsed caret when typing makes a token', async () => {
    const { user, onChange } = renderDraft('Ask [Ana](7)');
    await user.tab();
    // Renders the focus started land first, and the editor reads the moved caret from its
    // selectionchange (a task in jsdom) before the next key: a render between them would put the
    // editor's own caret back. ProseMirror also writes its caret back 20 ms after the focus when
    // the page's caret differs from the one it last read, so the caret moves only after that.
    await act(() => pause(20));
    const text = requireDefined(box().querySelector('p')?.firstChild);
    await act(async () => {
      document.getSelection()?.collapse(text, 4);
      await pause(0);
    });
    await user.keyboard('@');
    expect(pills()).toHaveLength(1);
    await user.keyboard('X');
    expect(onChange).toHaveBeenLastCalledWith('Ask X@[Ana](7)');
    expect(pills()).toHaveLength(1);
  });

  it('UIC-COMMENT-COMPOSER-2.2 puts the caret beyond an existing space', async () => {
    const { user, onChange } = renderDraft('Ask @a ');
    await user.tab();
    await user.keyboard('{ArrowLeft}');
    await screen.findByRole('option', { name: 'Ana' });
    await user.keyboard('{Enter}now');
    expect(onChange).toHaveBeenLastCalledWith('Ask @[Ana](7) now');
  });

  it('UIC-COMMENT-COMPOSER-2.1 skips lookups in a closed code span and resumes after it', async () => {
    const { user, search } = renderDraft('Ask @[Ana](7) `` ` ``');
    await user.tab();
    await user.keyboard('{ArrowLeft>2/}@a');
    expect(search).not.toHaveBeenCalled();
    await user.keyboard('{ArrowRight>2/} @a');
    expect(await screen.findByRole('option', { name: 'Ana' })).toBeVisible();
  });

  it('UIC-COMMENT-COMPOSER-2.6 hands the native selection to a deferred field', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const mentions = createCommentMentions({ search: () => Promise.resolve([]) });
    render(
      <CommentComposer
        deferMentions
        mentions={mentions}
        defaultValue="Ask first"
        onChange={onChange}
        onSubmit={vi.fn()}
      />,
    );
    const input = box();
    if (!(input instanceof HTMLTextAreaElement)) throw new Error('Expected a stand-in');
    input.setSelectionRange(4, 9, 'backward');
    await user.tab();
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard('now');
    expect(onChange).toHaveBeenLastCalledWith('Ask now');
  });
});
