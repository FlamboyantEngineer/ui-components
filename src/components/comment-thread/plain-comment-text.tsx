'use client';

import { Fragment, useMemo } from 'react';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import {
  type CommentTextSegment,
  parseMentions,
  toMentionKey,
} from '../comment-composer/comment-mentions.js';
import { PreviewTrigger } from '../hover-card/hover-card.js';
import type { CommentTextProps } from './comment-text.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import { CommentGalleryScope, CommentImage, renderCommentParts } from './comment-text-images.js';
import { tokenizeComment } from './comment-text-tokens.js';

export function MentionChip({
  segment,
  renderCard,
}: Pick<CommentTextProps, 'renderCard'> & {
  segment: Extract<CommentTextSegment, { kind: 'mention' }>;
}) {
  const kind = segment.mentionKind ?? 'person';
  const card = renderCard?.({ id: segment.id, name: segment.name, kind });
  const chip = <span {...hooks.slot('mention', { kind })}>{segment.name}</span>;
  if (isEmptyNode(card, { isBlankEmpty: true })) return chip;
  return (
    <PreviewTrigger key={toMentionKey(segment.id, kind)} preview={card}>
      {chip}
    </PreviewTrigger>
  );
}

/** The thread's default mention body keeps the Markdown engine out of plain replies. */
export function PlainCommentText({
  text,
  parse = parseMentions,
  renderCard,
  images,
  className,
  ...rest
}: Omit<CommentTextProps, 'format'>) {
  const tokens = useMemo(
    () => (images ? tokenizeComment(text, parse, { readsImages: true }) : null),
    [images, parse, text],
  );
  const segments = useMemo(() => (tokens ? [] : parse(text)), [tokens, parse, text]);
  const content = useMemo(() => {
    if (tokens && images) {
      const { resolve } = images;
      return renderCommentParts(tokens.read(tokens.source), {
        text: (part, key) => <Fragment key={key}>{tokens.restore(part)}</Fragment>,
        // Plain text reads no math, so every atom here is a mention.
        mention: (segment, key) =>
          segment.kind === 'math' ? (
            segment.raw
          ) : (
            <MentionChip key={key} segment={segment} renderCard={renderCard} />
          ),
        image: (image, placement) => (
          <CommentImage
            key={`image-${image.index}`}
            image={image}
            index={image.index}
            placement={placement}
            resolve={resolve}
          />
        ),
      });
    }
    return segments.map((segment, index) =>
      segment.kind === 'mention' ? (
        <MentionChip key={index} segment={segment} renderCard={renderCard} />
      ) : (
        <Fragment key={index}>{segment.text}</Fragment>
      ),
    );
  }, [tokens, images, segments, renderCard]);
  const root = (
    <span {...rest} {...hooks.root({ className, data: { format: 'plain' } })}>
      {content}
    </span>
  );
  if (!tokens || tokens.images.length === 0) return root;
  return (
    <CommentGalleryScope images={tokens.images} resolve={images?.resolve}>
      {root}
    </CommentGalleryScope>
  );
}
