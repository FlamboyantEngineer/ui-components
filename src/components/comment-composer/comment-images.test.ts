import { describe, expect, it } from 'vitest';
import {
  cancelImageUpload,
  settlePendingImages,
  startImageUpload,
} from './comment-image-uploads.js';
import {
  type CommentImages,
  holdsPendingImage,
  isImageLine,
  parseCommentImages,
  readCommentImage,
  serializeCommentImage,
  toPendingImageSource,
} from './comment-images.js';
import { parseMentions } from './comment-mentions.js';

describe('comment image tokens', () => {
  it('UIC-COMMENT-COMPOSER-3.1 writes an image with its alt text, size and source', () => {
    expect(serializeCommentImage({ source: 'asset:7f3a', alt: 'Pump curve', size: 'small' })).toBe(
      '![Pump curve|small](asset:7f3a)',
    );
    expect(serializeCommentImage({ source: 'asset:1', alt: '' })).toBe('![](asset:1)');
    expect(
      serializeCommentImage({ source: 'files/a(1).png', alt: 'a [b] | c\\d\nnext', size: 'full' }),
    ).toBe(String.raw`![a \[b\] \| c\\d next|full](files/a\(1\).png)`);
    expect(() => serializeCommentImage({ source: 'has space', alt: 'x' })).toThrow(Error);
    expect(() => serializeCommentImage({ source: '', alt: 'x' })).toThrow(Error);
  });

  it('UIC-COMMENT-COMPOSER-3.1 reads back what it writes, size word included', () => {
    const images = [
      { source: 'asset:7f3a', alt: 'Pump curve', size: 'medium' as const },
      { source: 'files/a(1).png', alt: String.raw`a [b] | c\d` },
      { source: 'disk:diagram-12', alt: 'Diagram, page 4', size: 'full' as const },
    ];
    for (const image of images) {
      const text = serializeCommentImage(image);
      expect(readCommentImage(text, 0)).toEqual({ kind: 'image', text, ...image });
    }
  });

  it('UIC-COMMENT-COMPOSER-3.1 cuts a long alt text without splitting a character', () => {
    const text = serializeCommentImage({ source: 'asset:1', alt: `${'x'.repeat(999)}😀` });
    expect(text).not.toMatch(/[\uD800-\uDFFF]/u);
    expect(readCommentImage(text, 0)).toMatchObject({ alt: 'x'.repeat(999) });
    expect(serializeCommentImage({ source: 'asset:1', alt: `${'x'.repeat(998)}😀y` })).toBe(
      `![${'x'.repeat(998)}😀](asset:1)`,
    );
  });

  it('UIC-COMMENT-COMPOSER-3.1 keeps an unknown word after the bar in the alt text', () => {
    expect(readCommentImage('![a|huge](asset:1)', 0)).toEqual({
      kind: 'image',
      text: '![a|huge](asset:1)',
      source: 'asset:1',
      alt: 'a|huge',
    });
    expect(readCommentImage('![a | small ](asset:1)', 0)).toMatchObject({
      alt: 'a',
      size: 'small',
    });
  });

  it('UIC-COMMENT-COMPOSER-3.1 leaves malformed, escaped and quoted images as text', () => {
    for (const text of [
      '![a](has space)',
      '![a](asset:1',
      '![a]asset:1',
      '![a\nb](asset:1)',
      '![a]()',
      '[a](asset:1)',
    ]) {
      expect(parseCommentImages(text)).toEqual([{ kind: 'text', text }]);
    }
    expect(parseCommentImages(String.raw`\![a](asset:1)`)).toEqual([
      { kind: 'text', text: String.raw`\![a](asset:1)` },
    ]);
    expect(parseCommentImages('`![a](asset:1)` and ![b](asset:2)')).toEqual([
      { kind: 'text', text: '`![a](asset:1)` and ' },
      { kind: 'image', text: '![b](asset:2)', source: 'asset:2', alt: 'b' },
    ]);
  });

  it('UIC-COMMENT-COMPOSER-3.1 reads code spans as mentions do, across a line break but no blank line', () => {
    const quoted = '`one\n![cat](a) @[Ana](1)\n`';
    expect(parseCommentImages(quoted)).toEqual([{ kind: 'text', text: quoted }]);
    expect(parseMentions(quoted)).toEqual([{ kind: 'text', text: quoted }]);
    // A blank line ends the paragraph, and the code span that never closed in it.
    const open = '`one\n\n![cat](a) @[Ana](1)\n`';
    expect(parseCommentImages(open).map(({ kind }) => kind)).toEqual(['text', 'image', 'text']);
    expect(parseMentions(open).map(({ kind }) => kind)).toEqual(['text', 'mention', 'text']);
  });

  it('UIC-COMMENT-COMPOSER-3.1 splits text into runs that join back into it', () => {
    const text = 'See ![A](asset:1) and\n![B|small](asset:2) ![C](asset:3)\nend';
    const segments = parseCommentImages(text);
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
    expect(segments.filter((segment) => segment.kind === 'image')).toHaveLength(3);
    const lines = text.split('\n').map((line) => parseCommentImages(line));
    expect(lines.map((line) => isImageLine(line))).toEqual([false, true, false]);
  });
});

const images = (upload: CommentImages['upload']): CommentImages => ({
  upload,
  resolve: (source) => source,
  accept: 'image/*',
  choose: undefined,
  maxBytes: undefined,
  renderField: () => null,
});

describe('comment image uploads', () => {
  it('UIC-COMMENT-COMPOSER-3.3 holds a draft back until its uploads are stored, then writes their sources', async () => {
    let finish: ((result: { source: string }) => void) | undefined;
    const stored = new Promise<{ source: string }>((resolve) => {
      finish = resolve;
    });
    const id = startImageUpload(
      images(() => stored),
      new File(['x'], 'shot.png', { type: 'image/png' }),
    );
    const draft = `Look:\n${serializeCommentImage({ source: toPendingImageSource(id), alt: 'Shot', size: 'small' })}`;
    expect(holdsPendingImage(draft)).toBe(true);
    expect(settlePendingImages(draft)).toEqual({ text: draft, isPending: true });
    finish?.({ source: 'asset:9' });
    await stored;
    await Promise.resolve();
    expect(settlePendingImages(draft)).toEqual({
      text: 'Look:\n![Shot|small](asset:9)',
      isPending: false,
    });
  });

  it('UIC-COMMENT-COMPOSER-3.3 aborts an upload the reader removes and forgets it', () => {
    let signal: AbortSignal | undefined;
    const id = startImageUpload(
      images((_file, options) => {
        signal = options.signal;
        return new Promise(() => {
          // Never settles: the reader removes the image first.
        });
      }),
      new File(['x'], 'shot.png', { type: 'image/png' }),
    );
    cancelImageUpload(id);
    expect(signal?.aborted).toBe(true);
    const draft = serializeCommentImage({ source: toPendingImageSource(id), alt: '' });
    expect(settlePendingImages(draft).isPending).toBe(true);
  });
});
