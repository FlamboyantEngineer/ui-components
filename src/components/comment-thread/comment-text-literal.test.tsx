import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { CommentText } from './comment-text.js';

describe('CommentText in interactive and literal Markdown contexts', () => {
  it('UIC-COMMENT-THREAD-3.4 puts a code block in the tab order only while it overflows', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(<CommentText format="markdown" text="    short" />);
    const block = htmlElement(container.querySelector('pre'));
    expect(block).not.toHaveAttribute('tabindex');
    const width = vi.spyOn(block, 'scrollWidth', 'get').mockReturnValue(640);
    vi.spyOn(block, 'clientWidth', 'get').mockReturnValue(320);
    rerender(<CommentText format="markdown" text="    a much longer sample" />);
    await user.tab();
    expect(block).toHaveFocus();
    width.mockReturnValue(320);
    rerender(<CommentText format="markdown" text="    short" />);
    expect(block).not.toHaveAttribute('tabindex');
  });

  it.each(['markdown-inline', 'markdown'] as const)(
    'UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.4 keeps %s image descriptions literal, even when the image URL is rejected',
    (format) => {
      const renderCard = vi.fn(() => <p>Preview</p>);
      const { container } = render(
        <CommentText
          format={format}
          text="![**Ask** @[Ana](ana)](/safe.png) ![See @[Bo](bo)](data:image/png,0) @[Jo](jo)"
          renderCard={renderCard}
        />,
      );
      expect(container).toHaveTextContent('Ask @[Ana](ana) See @[Bo](bo) Jo');
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.getByRole('button')).toHaveAccessibleName('Jo');
      expect(renderCard).toHaveBeenCalledExactlyOnceWith({ id: 'jo', name: 'Jo', kind: 'person' });
    },
  );

  it('UIC-COMMENT-THREAD-3.4 leaves links and mention cards outside a task label available', () => {
    const renderCard = vi.fn(() => <p>Preview</p>);
    render(
      <CommentText
        format="markdown"
        text={
          '- [ ] [Ask **@[Ana](ana)**](/team) or <ask@example.com>\n\n  [Docs](/docs) @[Bo](bo)'
        }
        renderCard={renderCard}
      />,
    );
    expect(screen.getByRole('checkbox')).toHaveAccessibleName('Ask Ana or ask@example.com');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/docs');
    expect(screen.getByRole('button')).toHaveAccessibleName('Bo');
    expect(renderCard).toHaveBeenCalledExactlyOnceWith({ id: 'bo', name: 'Bo', kind: 'person' });
  });

  it('UIC-COMMENT-THREAD-3.3 allows only one link when an autolink occurs in a link label', () => {
    render(<CommentText text="[Read <https://example.com>](/outer)" format="markdown-inline" />);
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://example.com');
  });
});
