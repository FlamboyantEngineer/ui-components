import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { parseMentions } from '../comment-composer/comment-mentions.js';
import { CommentText } from './comment-text.js';

describe('CommentText mention previews', () => {
  it('UIC-COMMENT-THREAD-3.2 keeps empty previews inert and accepts zero as content', async () => {
    const user = userEvent.setup();
    const cards = [false, true, '', ' ', null, undefined, 0];
    render(
      <CommentText
        text={cards.map((_, id) => `@[Name ${id}](${id})`).join(' ')}
        renderCard={({ id }) => cards[Number(id)]}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Name 6' }));
    expect(await screen.findByText('0')).toBeVisible();
  });

  it.each(['plain', 'markdown-inline', 'markdown'] as const)(
    'UIC-COMMENT-THREAD-3.2 closes the %s preview when its id or kind changes',
    async (format) => {
      const user = userEvent.setup();
      const body = (text: string) => (
        <CommentText
          format={format}
          text={text}
          renderCard={({ kind, id }) => (
            <p>
              {kind} {id}
            </p>
          )}
        />
      );
      const { rerender } = render(body('@[Ana](a)'));
      await user.click(screen.getByRole('button', { name: 'Ana' }));
      expect(await screen.findByText('person a')).toBeVisible();
      rerender(body('@[Ana Lopez](a)'));
      expect(screen.getByText('person a')).toBeVisible();
      rerender(body('@[Jon](j)'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Jon' }));
      expect(await screen.findByText('person j')).toBeVisible();
      rerender(body('@group[Team](j)'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Team' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    },
  );
});

describe('CommentText block Markdown parsing', () => {
  it('UIC-COMMENT-THREAD-3.4 lets a parser wrapper keep mentions after fenced code', () => {
    const text = ['~~~', '`', '~~~', '', 'Ask @[Ana](a) about `labels`'].join('\n');
    const parse = vi.fn((source: string) => parseMentions(source));
    render(<CommentText format="markdown" text={text} parse={parse} />);
    expect(parse).toHaveBeenCalledExactlyOnceWith(text);
    expect(screen.getByText('Ana')).toHaveClass('ui-comment-text__mention');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.4 matches reference labels by the original custom token', () => {
    render(
      <CommentText
        format="markdown"
        text={'[read][@ana]\n\n[@ana][]\n\n[@ana]: /profile'}
        parse={(text) =>
          text
            .split(/(@ana)/g)
            .map((part) =>
              part === '@ana'
                ? { kind: 'mention', text: part, id: 'a', name: 'Ana' }
                : { kind: 'text', text: part },
            )
        }
        renderCard={() => <p>Profile</p>}
      />,
    );
    expect(screen.getByRole('link', { name: 'read' })).toHaveAttribute('href', '/profile');
    expect(screen.getByRole('link', { name: 'Ana' })).toHaveAttribute('href', '/profile');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe.each(['markdown-inline', 'markdown'] as const)(
  'CommentText literal mentions in %s',
  (format) => {
    it('UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.4 leaves malformed tokens literal and recovers a later chip', () => {
      const broken = `@[](x) @[Ana]() @Bad[Jon](j) @[${'x'.repeat(257)}](long) @[A](oops and`;
      const { container } = render(
        <CommentText
          format={format}
          text={`${broken} @[Lee](l)`}
          renderCard={({ name }) => <p>{name}</p>}
        />,
      );
      expect(container).toHaveTextContent(`${broken} Lee`);
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.getAllByRole('button')).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Lee' })).toBeVisible();
    });

    it('UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.4 respects tokens a host keeps as text', () => {
      const text = 'Ask @[Ana](a) about [labels](/labels)';
      const { container } = render(
        <CommentText
          format={format}
          text={text}
          parse={(source) => [{ kind: 'text', text: source }]}
        />,
      );
      expect(container).toHaveTextContent('Ask @[Ana](a) about labels');
      expect(screen.getAllByRole('link')).toHaveLength(1);
      expect(screen.getByRole('link', { name: 'labels' })).toHaveAttribute('href', '/labels');
    });
  },
);
