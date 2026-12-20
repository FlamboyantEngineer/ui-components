'use client';

// Comment images as a host makes them: where they are stored and shown from, and the text box that
// takes them (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-3).

import type { CommentImageOptions, CommentImages } from '../comment-images.js';
import { CommentMentionField } from './comment-mention-field.js';

/**
 * Images for `CommentComposer`, `CommentThread`, `CommentThreadReply` and `CommentText`: pasted,
 * dropped and chosen image files are stored through `upload` and written into the text as
 * `![alt|size](source)`, and every image a comment names loads from the address `resolve` gives
 * its source. Make it once, outside render or in `useMemo`.
 */
export function createCommentImages(options: CommentImageOptions): CommentImages {
  const images: CommentImages = {
    upload: options.upload,
    resolve: options.resolve,
    choose: options.choose,
    accept: options.accept ?? 'image/*',
    maxBytes: options.maxBytes,
    renderField: (field) => (
      <CommentMentionField field={field} mentions={field.mentions} images={images} />
    ),
  };
  return images;
}
