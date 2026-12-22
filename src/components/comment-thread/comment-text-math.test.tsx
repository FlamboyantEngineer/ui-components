import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MathRenderer } from '../../core/math-renderer.js';
import { CommentText } from './comment-text.js';

/** Typesets every source as one identifier, so a test can find it by its text. */
const renderMath: MathRenderer = (source, { displayMode }) =>
  source.includes('bad')
    ? { ok: false, message: 'Undefined control sequence' }
    : {
        ok: true,
        mathml: `<math display="${displayMode ? 'block' : 'inline'}"><mi>${source}</mi></math>`,
      };

describe('CommentText math', () => {
  it('UIC-COMMENT-THREAD-3.7 typesets inline and display math in block Markdown', async () => {
    const { container } = render(
      <CommentText
        format="markdown"
        math
        renderMath={renderMath}
        text={'Area **is** $r2$ and\n\n$$sum$$\n\nnot `$code$` or $5 and $10.'}
      />,
    );
    expect((await screen.findByText('r2')).closest('math')?.getAttribute('display')).toBe('inline');
    expect(screen.getByText('sum').closest('math')?.getAttribute('display')).toBe('block');
    const slots = container.querySelectorAll('.ui-comment-text__math');
    expect([...slots].map((slot) => slot.getAttribute('data-display'))).toEqual([
      'inline',
      'display',
    ]);
    expect(container.querySelector('code')).toHaveTextContent('$code$');
    expect(container).toHaveTextContent('or $5 and $10.');
    expect(container.querySelector('strong')).toHaveTextContent('is');
  });

  it('UIC-COMMENT-THREAD-3.7 shows math that does not typeset as written', async () => {
    const { container } = render(
      <CommentText
        format="markdown-inline"
        math
        renderMath={renderMath}
        text={String.raw`See $\bad{x}$.`}
      />,
    );
    const slot = container.querySelector('.ui-comment-text__math');
    await expect.poll(() => slot?.getAttribute('data-status')).toBe('invalid');
    expect(slot).toHaveTextContent(String.raw`$\bad{x}$`);
    expect(slot).toHaveAttribute('title', 'Undefined control sequence');
    expect(container.querySelector('math')).toBeNull();
  });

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

  it('UIC-COMMENT-THREAD-3.7 keeps typeset math when renderMath is a new function each render', async () => {
    let calls = 0;
    const counted = (): MathRenderer => (source, options) => {
      calls += 1;
      return renderMath(source, options);
    };
    const { container, rerender } = render(
      <CommentText format="markdown" renderMath={counted()} text="Then $kept$" />,
    );
    const first = await screen.findByText('kept');
    rerender(<CommentText format="markdown" renderMath={counted()} text="Then $kept$" />);
    expect(screen.getByText('kept')).toBe(first);
    expect(container.querySelector('.ui-comment-text__math-source')).toBeNull();
    expect(calls).toBe(1);
  });

  it('UIC-COMMENT-THREAD-3.7 draws math it typeset before at once when it mounts again', async () => {
    const { unmount } = render(
      <CommentText format="markdown" renderMath={renderMath} text="Then $kept$" />,
    );
    await screen.findByText('kept');
    unmount();
    const { container } = render(
      <CommentText format="markdown" renderMath={renderMath} text="Then $kept$" />,
    );
    expect(screen.getByText('kept').localName).toBe('mi');
    expect(container.querySelector('.ui-comment-text__math-source')).toBeNull();
  });

  it('UIC-COMMENT-THREAD-3.7 leaves math longer than 10,000 characters as written', async () => {
    const asked: number[] = [];
    const counted: MathRenderer = (source, options) => {
      asked.push(source.length);
      return renderMath(source, options);
    };
    const long = 'x'.repeat(10_001);
    const { container } = render(
      <CommentText format="markdown" renderMath={counted} text={`$${long}$ and $y$`} />,
    );
    await screen.findByText('y');
    const slot = container.querySelector('.ui-comment-text__math');
    expect(slot).toHaveAttribute('data-status', 'invalid');
    expect(slot).toHaveAttribute('title', expect.stringMatching(/^Longer than 10,?000 /));
    expect(slot).toHaveTextContent(`$${long}$`);
    expect(asked).toEqual([1]);
  });
});
