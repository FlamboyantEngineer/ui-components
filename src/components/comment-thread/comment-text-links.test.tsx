import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CommentText } from './comment-text.js';
import { CommentThread } from './comment-thread.js';
import { CommentThreadReply } from './formatted/index.js';

const text = 'See www.example.com and [the item](item:42).';

describe('Comment links', () => {
  it('UIC-COMMENT-THREAD-3.8 links written addresses and host schemes in both Markdown formats', () => {
    const { rerender } = render(<CommentText text={text} format="markdown" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    for (const format of ['markdown', 'markdown-inline'] as const) {
      rerender(<CommentText text={text} format={format} webLinks linkSchemes={['item']} />);
      expect(screen.getByRole('link', { name: /^www\.example\.com/ })).toHaveAttribute(
        'href',
        'https://www.example.com',
      );
      expect(screen.getByRole('link', { name: 'the item' })).toHaveAttribute('href', 'item:42');
    }
    rerender(<CommentText text={text} webLinks linkSchemes={['item']} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.8 passes the thread’s links to replies that do not set their own', () => {
    render(
      <CommentThread webLinks linkSchemes={['item']}>
        <CommentThreadReply author={{ name: 'Lee' }} text={text} format="markdown" />
        <CommentThreadReply
          author={{ name: 'Kim' }}
          text="Also www.example.org"
          format="markdown"
          webLinks={false}
        />
      </CommentThread>,
    );
    expect(screen.getByRole('link', { name: /^www\.example\.com/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'the item' })).toHaveAttribute('href', 'item:42');
    expect(screen.queryByRole('link', { name: /example\.org/ })).not.toBeInTheDocument();
  });
});
