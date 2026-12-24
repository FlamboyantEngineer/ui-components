'use client';

import { Fragment, useMemo } from 'react';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { splitCommentImages } from '../comment-composer/comment-images.js';
import {
  type CommentTextSegment,
  parseMentions,
  toMentionKey,
} from '../comment-composer/comment-mentions.js';
import { PreviewTrigger } from '../hover-card/hover-card.js';
import type { CommentTextProps } from './comment-text.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import {
  CommentGalleryScope,
  CommentImage,
  isImageAtom,
  renderCommentParts,
} from './comment-text-images.js';
import { readPlainParts } from './comment-text-tokens.js';

type MentionSegment = Extract<CommentTextSegment, { kind: 'mention' }>;

export function MentionChip({
  segment,
  renderCard,
}: Pick<CommentTextProps, 'renderCard'> & {
  segment: MentionSegment;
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
  const parts = useMemo(() => {
    const segments = parse(text);
    return readPlainParts(text, images ? splitCommentImages(segments) : segments);
  }, [images, parse, text]);
  const resolve = images?.resolve;
  const content = useMemo(
    () =>
      renderCommentParts<MentionSegment>(parts, {
        text: (part, key) => <Fragment key={key}>{part}</Fragment>,
        mention: (segment, key) => (
          <MentionChip key={key} segment={segment} renderCard={renderCard} />
        ),
        image: (image, placement) =>
          resolve && (
            <CommentImage
              key={`image-${image.index}`}
              image={image}
              index={image.index}
              placement={placement}
              resolve={resolve}
            />
          ),
      }),
    [parts, resolve, renderCard],
  );
  const root = (
    <span {...rest} {...hooks.root({ className, data: { format: 'plain' } })}>
      {content}
    </span>
  );
  const atoms = parts.filter(isImageAtom);
  if (atoms.length === 0) return root;
  return (
    <CommentGalleryScope images={atoms} resolve={resolve}>
      {root}
    </CommentGalleryScope>
  );
}
