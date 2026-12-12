'use client';

// A comment's text read as block Markdown (specs/COMMENT-THREAD.md, UIC-COMMENT-THREAD-3.4): the
// Markdown component draws the lists, quotes, code blocks and tables, and these overrides keep the
// mentions as chips, write their tokens back where text shows as written, and keep the inline
// rules of UIC-COMMENT-THREAD-3.3.

import type { ReactNode } from 'react';
import { isSafeUrl } from '../../utils/safe-url.js';
import type { CommentTextSegment } from '../comment-composer/comment-mentions.js';
import { Link } from '../link/link.js';
import { Markdown } from '../markdown/markdown.js';
import { markdownHooks } from '../markdown/markdown-hooks.js';
import type { MarkdownRenderNode } from '../markdown/markdown-place.js';
import {
  externalUrl,
  type MentionSegment,
  type RenderMention,
  renderText,
  restoreText,
  writeMarkers,
} from './comment-text-markdown.js';

/** The overrides that turn markers back into chips, or into their tokens inside code. */
function createCommentRenderNode(
  mentions: readonly MentionSegment[],
  renderMention: RenderMention,
): MarkdownRenderNode {
  return (node, children, { isInteractive }) => {
    switch (node.type) {
      case 'text':
        return renderText(node.text, { mentions, renderMention, isInLink: isInteractive });
      case 'inlineCode':
        return (
          <code {...markdownHooks.slot('code')} dir="ltr">
            {restoreText(node.text, mentions)}
          </code>
        );
      case 'codeBlock':
        return (
          <pre {...markdownHooks.slot('code-block', { language: node.language })} dir="ltr">
            <code>{restoreText(node.text, mentions)}</code>
          </pre>
        );
      case 'link': {
        const href = restoreText(node.href, mentions);
        if (!isSafeUrl(href)) return children;
        const title = node.title ? restoreText(node.title, mentions) : undefined;
        return (
          <Link href={href} isExternal={externalUrl.test(href)} title={title}>
            {children}
          </Link>
        );
      }
      case 'image':
        // A comment shows no pictures from its text: the image reads as its alt text.
        return restoreText(node.alt, mentions);
      case 'heading':
        // A comment adds no headings to the page's outline: a heading reads as a strong paragraph.
        return (
          <p>
            <strong>{children}</strong>
          </p>
        );
      default:
        return undefined;
    }
  };
}

/** The segments of a comment's text read as block Markdown, with mentions drawn as chips. */
export function renderMarkdownBlocksComment(
  segments: readonly CommentTextSegment[],
  renderMention: RenderMention,
): ReactNode {
  const { source, mentions } = writeMarkers(segments);
  return <Markdown source={source} renderNode={createCommentRenderNode(mentions, renderMention)} />;
}
