import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createCommentMentions } from '../../comment-composer/rich/create-comment-mentions.js';
import { CommentThread } from '../comment-thread.js';
import { CommentThreadReply } from './index.js';

const author = { name: 'Lee' };
const mentions = createCommentMentions({
  search: () => Promise.resolve([]),
  parse: (text) => [{ kind: 'mention', text, name: 'Ana', id: 'a' }],
});

describe('Formatted comments', () => {
  it('UIC-COMMENT-THREAD-3.5 reads the thread parser and renders a mention card', async () => {
    const user = userEvent.setup();
    render(
      <CommentThread mentions={mentions}>
        <CommentThreadReply
          author={author}
          text="<@a>"
          format="markdown"
          renderMentionCard={(person) => <p>About {person.name}</p>}
        />
      </CommentThread>,
    );
    await user.click(screen.getByRole('button', { name: 'Ana' }));
    expect(await screen.findByText('About Ana')).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-3.5 uses a reply parser before the thread parser and caller children before text', () => {
    render(
      <CommentThread mentions={mentions}>
        <CommentThreadReply
          author={author}
          text="**@[Jon](j)**"
          format="markdown-inline"
          mentions={createCommentMentions({ search: () => Promise.resolve([]) })}
        />
        <CommentThreadReply author={author} text="<@a>" format="markdown">
          Custom body
        </CommentThreadReply>
      </CommentThread>,
    );
    expect(screen.getByText('Jon')).toHaveClass('ui-comment-text__mention');
    expect(screen.getByText('Custom body')).toBeVisible();
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.5 starts the editor from the same stored text', async () => {
    const user = userEvent.setup();
    render(
      <CommentThreadReply author={author} text="- Pears" format="markdown" onEdit={vi.fn()} />,
    );
    expect(screen.getByRole('listitem')).toHaveTextContent('Pears');
    await user.click(screen.getByRole('button', { name: 'Comment actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('textbox', { name: 'Edit comment' })).toHaveValue('- Pears');
  });
});
