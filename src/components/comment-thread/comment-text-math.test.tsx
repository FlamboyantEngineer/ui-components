import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { describeMathText, renderMath } from '../../../test/math-text-cases.js';
import { CommentText } from './comment-text.js';

describeMathText({
  id: 'UIC-COMMENT-THREAD-3.7',
  rootClass: 'ui-comment-text',
  renderText: (text, renderMath) => (
    <CommentText format="markdown" math renderMath={renderMath} text={text} />
  ),
  renderInlineText: (text, renderMath) => (
    <CommentText format="markdown-inline" math renderMath={renderMath} text={text} />
  ),
});

describe('CommentText math', () => {
  it('UIC-COMMENT-THREAD-3.7 keeps the Markdown of math source out of emphasis and mentions', async () => {
    render(
      <CommentText
        format="markdown"
        math
        renderMath={renderMath}
        text="Ask @[Ana](ana): $a*b*c$"
      />,
    );
    expect((await screen.findByText('a*b*c')).localName).toBe('mi');
    expect(screen.getByText('Ana')).toHaveClass('ui-comment-text__mention');
  });

  it('UIC-COMMENT-THREAD-3.7 reads math by default, and none with math false or in plain text', async () => {
    const { container, rerender } = render(
      <CommentText format="markdown" math={false} text="$x$" />,
    );
    expect(container).toHaveTextContent('$x$');
    expect(container.querySelector('.ui-comment-text__math')).toBeNull();
    rerender(<CommentText math renderMath={renderMath} text="$x$" />);
    expect(container).toHaveTextContent('$x$');
    expect(container.querySelector('.ui-comment-text__math')).toBeNull();
    rerender(<CommentText format="markdown" renderMath={renderMath} text="$x$" />);
    expect((await screen.findByText('x')).localName).toBe('mi');
  });

  it('UIC-COMMENT-THREAD-3.7 UIC-COMMENT-THREAD-3.6 keeps dollars in image alt text and reads math beside images', async () => {
    const { container } = render(
      <CommentText
        format="markdown"
        renderMath={renderMath}
        images={{ resolve: (source) => `https://cdn.test/${source}` }}
        text={'Costs ![Price $a$ tag](asset:1) and $m$'}
      />,
    );
    expect((await screen.findByText('m')).localName).toBe('mi');
    expect(container.querySelectorAll('.ui-comment-text__math')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Price \$a\$ tag/ })).toBeInTheDocument();
  });
});
