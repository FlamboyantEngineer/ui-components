'use client';

import { createElement, Fragment, type ReactNode, useMemo } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import {
  type CommentTextSegment,
  type MentionCandidate,
  type MentionKind,
  parseMentions,
} from '../comment-composer/comment-mentions.js';
import { PreviewTrigger } from '../hover-card/hover-card.js';
import { renderMarkdownBlocksComment } from './comment-text-blocks.js';
import { type MentionSegment, renderMarkdownComment } from './comment-text-markdown.js';

/**
 * How a comment's text reads: as `plain` text, as inline Markdown (`markdown-inline`), or as block
 * Markdown (`markdown`), which adds lists, quotes, code blocks and tables to the inline syntax.
 */
export type CommentTextFormat = 'plain' | 'markdown-inline' | 'markdown';

export interface CommentTextProps extends BaseProps, RefProps<HTMLElement> {
  /** The comment's stored text, with its mentions as tokens. */
  text: string;
  /**
   * `plain` (the default) shows the text as written; `markdown-inline` reads emphasis, strong,
   * strikethrough, code spans, safe links and line breaks, keeps raw HTML as text and keeps chips;
   * `markdown` reads those and lists, task lists, block quotes, code blocks and tables too, in a
   * `<div>` in place of the `<span>`.
   */
  format?: CommentTextFormat | undefined;
  /** Splits the text into text and mentions. Defaults to `parseMentions`, for `@[Name](id)`. */
  parse?: ((text: string) => readonly CommentTextSegment[]) | undefined;
  /**
   * The card a mention's chip opens, such as a person's details; without one the chip is
   * plain text. It receives what the mention names, `kind` included.
   */
  renderCard?:
    | ((person: Pick<MentionCandidate, 'id' | 'name'> & { kind: MentionKind }) => ReactNode)
    | undefined;
}

const hooks = createHooks('comment-text', ['mention']);

/** Each run with its offset in the text, which keys it stably across renders of the same text. */
function toKeyedSegments(segments: readonly CommentTextSegment[]) {
  let at = 0;
  return segments.map((segment) => {
    const key = at;
    at += segment.text.length;
    return { key, segment };
  });
}

/**
 * A mention as a chip named by the person, which opens their card when the host has one and the
 * chip is not inside a link.
 */
function MentionChip({
  segment,
  renderCard,
}: Pick<CommentTextProps, 'renderCard'> & {
  segment: Extract<CommentTextSegment, { kind: 'mention' }>;
}) {
  const kind = segment.mentionKind ?? 'person';
  const card = renderCard?.({ id: segment.id, name: segment.name, kind });
  const chip = <span {...hooks.slot('mention', { kind })}>{segment.name}</span>;
  if (card === undefined || card === null) return chip;
  return <PreviewTrigger preview={card}>{chip}</PreviewTrigger>;
}

/**
 * A comment's stored text for reading: its plain text, and each mention as a chip that shows the
 * person's name and, with `renderCard`, opens their card.
 */
export function CommentText({
  text,
  format = 'plain',
  parse = parseMentions,
  renderCard,
  className,
  ...rest
}: CommentTextProps) {
  // A thread renders every comment again whenever it renders: parse and draw only on new text.
  const segments = useMemo(() => parse(text), [parse, text]);
  const content = useMemo(() => {
    if (format === 'plain') {
      return toKeyedSegments(segments).map(({ key, segment }) =>
        segment.kind === 'mention' ? (
          <MentionChip key={key} segment={segment} renderCard={renderCard} />
        ) : (
          <Fragment key={key}>{segment.text}</Fragment>
        ),
      );
    }
    const renderMention = (segment: MentionSegment, isInLink: boolean) => (
      <MentionChip segment={segment} renderCard={isInLink ? undefined : renderCard} />
    );
    return format === 'markdown'
      ? renderMarkdownBlocksComment(segments, renderMention)
      : renderMarkdownComment(segments, renderMention);
  }, [segments, format, renderCard]);
  // Blocks cannot sit in a span: block Markdown draws its root as a div.
  return createElement(
    format === 'markdown' ? 'div' : 'span',
    { ...rest, ...hooks.root({ className, data: { format } }) },
    content,
  );
}
