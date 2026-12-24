import { fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { createCommentImages } from '../comment-composer/rich/create-comment-images.js';
import { CommentText, type CommentTextFormat } from './comment-text.js';
import { CommentThread } from './comment-thread.js';
import { CommentThreadReply } from './comment-thread-reply.js';

const images = {
  resolve: (source: string) =>
    source.startsWith('asset:') ? `https://cdn.test/${source.slice(6)}.png` : null,
};

const formats: CommentTextFormat[] = ['plain', 'markdown-inline', 'markdown'];

describe('CommentText images', () => {
  it.each(formats)(
    'UIC-COMMENT-THREAD-3.6 shows a line of images as a row and an image in a sentence inline (%s)',
    (format) => {
      const { container } = render(
        <CommentText
          format={format}
          images={images}
          text={'Before\n![Left|small](asset:1) ![Right](asset:2)\nSee ![icon](asset:3) here'}
        />,
      );
      const row = container.querySelector('.ui-comment-text__images');
      expect(row).toHaveAttribute('data-count', '2');
      const [left, right, icon] = container.querySelectorAll('.ui-comment-text__image');
      expect(left).toHaveAttribute('data-placement', 'block');
      expect(left).toHaveAttribute('data-size', 'small');
      expect(right).toHaveAttribute('data-placement', 'block');
      expect(right).not.toHaveAttribute('data-size');
      expect(icon).toHaveAttribute('data-placement', 'inline');
      expect(row?.contains(left ?? null)).toBe(true);
      expect(row?.contains(icon ?? null)).toBe(false);
      expect(screen.getByRole('button', { name: 'View image: Left' })).toBeInTheDocument();
      expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/1.png');
      expect(container).toHaveTextContent('Before');
      expect(container).toHaveTextContent('See');
      expectHooksMatchSpec(container, 'COMMENT-THREAD', {
        slots: ['images', 'image', 'image-picture', 'image-button'],
      });
    },
  );

  it('UIC-COMMENT-THREAD-3.6 shows the alt text of a source the host does not keep, loading nothing', () => {
    const { container } = render(
      <CommentText
        format="markdown"
        images={images}
        text="![Tracker](https://example.com/p.gif)"
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.ui-comment-text__image')).toHaveAttribute(
      'data-missing',
      'true',
    );
    expect(container).toHaveTextContent('Tracker');
  });

  it('UIC-COMMENT-THREAD-3.6 leaves image tokens as written without images', () => {
    const { container } = render(<CommentText text="![A](asset:1)" />);
    expect(container).toHaveTextContent('![A](asset:1)');
    expect(container.querySelector('img')).toBeNull();
  });

  it('UIC-COMMENT-THREAD-3.6 keeps an image in a code span as its text', () => {
    const { container } = render(
      <CommentText format="markdown" images={images} text="Write `![A](asset:1)` like this" />,
    );
    expect(container.querySelector('code')).toHaveTextContent('![A](asset:1)');
    expect(container.querySelector('img')).toBeNull();
  });

  it.each([undefined, images])(
    'UIC-COMMENT-THREAD-3.2 UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.6 shows quoted tokens of a plain comment as written, with images or not',
    (given) => {
      const text = [
        'use `@[Ana](1)` here',
        'use `![cat](asset:1)` here',
        String.raw`use \@[Ana](1) and \![cat](asset:1) here`,
      ].join('\n');
      const { container } = render(<CommentText format="plain" images={given} text={text} />);
      expect(container).toHaveTextContent(text.replaceAll('\n', ' '));
      expect(container.querySelector('.ui-comment-text__mention')).toBeNull();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    },
  );

  it('UIC-COMMENT-THREAD-3.6 opens the viewer on the pressed image, paging through the others', async () => {
    const user = userEvent.setup();
    render(
      <CommentText format="plain" images={images} text={'![First](asset:1)\n![Second](asset:2)'} />,
    );
    await user.click(screen.getByRole('button', { name: 'View image: Second' }));
    const viewer = await screen.findByRole('dialog');
    expect(within(viewer).getByRole('heading', { name: 'Second' })).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.6 shows the images of a thread comment without children', () => {
    const { container } = render(
      <CommentThread
        images={createCommentImages({
          upload: () => Promise.reject(new Error('Not used')),
          resolve: images.resolve,
        })}
        aria-label="Thread"
      >
        <CommentThreadReply
          id="1"
          author={{ name: 'Ana' }}
          text={'Screenshot:\n![Diagram|medium](asset:8)'}
        />
      </CommentThread>,
    );
    const image = container.querySelector('.ui-comment-text__image');
    expect(image).toHaveAttribute('data-size', 'medium');
    expect(screen.getByRole('button', { name: 'View image: Diagram' })).toBeInTheDocument();
  });

  it.each(formats)(
    'UIC-COMMENT-THREAD-3.6 shows a comment with a long run of spaces before an image at once (%s)',
    (format) => {
      const spaces = ' '.repeat(3000);
      const started = performance.now();
      const { container } = render(
        <CommentText format={format} images={images} text={`a${spaces}x \t\n![Left](asset:1)`} />,
      );
      expect(performance.now() - started).toBeLessThan(1000);
      expect(container.querySelector('.ui-comment-text__images')).toBeInTheDocument();
      expect(container).toHaveTextContent(`a${spaces}x`, { normalizeWhitespace: false });
    },
  );

  it.each(formats)(
    'UIC-COMMENT-THREAD-3.6 shows only the new text once a comment with images changes (%s)',
    (format) => {
      const text = (source: string) => (
        <CommentText format={format} images={images} text={source} />
      );
      const { container, rerender } = render(text('Hi @[Ann](1) and @[Bob](2) see ![p](asset:1)'));
      rerender(text('@[Bob](2) and @[Ann](1) x'));
      rerender(text('Yo @[Zed](3)'));
      expect(container).toHaveTextContent(/^Yo Zed$/);
    },
  );

  it.each(formats)(
    'UIC-COMMENT-THREAD-3.6 shows the description of an image that fails to load, out of the viewer (%s)',
    async (format) => {
      const user = userEvent.setup();
      const { container } = render(
        <CommentText
          format={format}
          images={images}
          text={'![Lost chart](asset:1) ![](asset:2) ![Kept](asset:3)'}
        />,
      );
      const [first, second] = container.querySelectorAll('img');
      if (!first || !second) throw new Error('The comment drew no pictures.');
      fireEvent.error(first);
      fireEvent.error(second);
      const [lost, unnamed, kept] = container.querySelectorAll('.ui-comment-text__image');
      expect(lost).toHaveAttribute('data-missing', 'true');
      expect(lost).toHaveTextContent('Lost chart');
      expect(unnamed).toHaveTextContent('Image unavailable');
      expect(kept).not.toHaveAttribute('data-missing');
      await user.click(screen.getByRole('button', { name: 'View image: Kept' }));
      const viewer = await screen.findByRole('dialog');
      expect(within(viewer).queryByRole('button', { name: 'Previous' })).not.toBeInTheDocument();
    },
  );
});
