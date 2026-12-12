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
  className,
  ...rest
}: Omit<CommentTextProps, 'format'>) {
  const segments = useMemo(() => parse(text), [parse, text]);
  const content = useMemo(
    () =>
      segments.map((segment, index) =>
        segment.kind === 'mention' ? (
          <MentionChip key={index} segment={segment} renderCard={renderCard} />
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        ),
      ),
    [segments, renderCard],
  );
  return (
    <span {...rest} {...hooks.root({ className, data: { format: 'plain' } })}>
      {content}
    </span>
  );
}
