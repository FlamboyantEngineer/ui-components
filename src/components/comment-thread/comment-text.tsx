'use client';

import type { ReactNode } from 'react';
import type { MathRenderer } from '../../core/math-renderer.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import type { CommentImages } from '../comment-composer/comment-images.js';
import type {
  CommentTextSegment,
  MentionCandidate,
  MentionKind,
} from '../comment-composer/comment-mentions.js';
import { MarkdownCommentText } from './comment-text-markdown.js';
import { PlainCommentText } from './plain-comment-text.js';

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
  /**
   * Reads `$…$` as inline math and `$$…$$` as display math in the Markdown formats, typeset by
   * `renderMath`. On by default; `false` keeps the dollars as text. `plain` text never reads math.
   */
  math?: boolean | undefined;
  /**
   * Typesets math to MathML. Defaults to the provider's `renderMath`; with neither, math shows as
   * its source.
   */
  renderMath?: MathRenderer | undefined;
  /** Splits the text into text and mentions. Defaults to `parseMentions`, for `@[Name](id)`. */
  parse?: ((text: string) => readonly CommentTextSegment[]) | undefined;
  /**
   * The card a mention's chip opens, such as a person's details; without one the chip is
   * plain text. It receives what the mention names, `kind` included.
   */
  renderCard?:
    | ((person: Pick<MentionCandidate, 'id' | 'name'> & { kind: MentionKind }) => ReactNode)
    | undefined;
  /**
   * Shows the images the text names (`![alt|size](source)`), from `createCommentImages`: each loads
   * from the address its `resolve` gives, alone or in a row on a line of images only, at the text's
   * height inside a sentence, and opens the viewer on a press. Without it they read as written in
   * plain text and as their alt text in Markdown.
   */
  images?: Pick<CommentImages, 'resolve'> | undefined;
  /**
   * Makes each web address written as plain text in the Markdown formats a link of the same words
   * (UIC-MARKDOWN-1.15). Defaults to `false`.
   */
  webLinks?: boolean | undefined;
  /**
   * Keeps links of the host's own schemes (such as `app` for `app:settings`) in the Markdown
   * formats (UIC-MARKDOWN-1.16); they reach the host through the provider's link renderer.
   */
  linkSchemes?: readonly string[] | undefined;
}

/**
 * A comment's stored text for reading, with optional Markdown and cards for its mentions.
 */
export function CommentText({ format = 'plain', ...props }: CommentTextProps) {
  if (format === 'plain') {
    const {
      math: _math,
      renderMath: _renderMath,
      webLinks: _webLinks,
      linkSchemes: _linkSchemes,
      ...plain
    } = props;
    return <PlainCommentText {...plain} />;
  }
  return <MarkdownCommentText {...props} format={format} />;
}
