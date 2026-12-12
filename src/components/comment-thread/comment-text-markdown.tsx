'use client';

import { createElement, type ReactNode, useMemo } from 'react';
import { isSafeUrl } from '../../utils/safe-url.js';
import { Link } from '../link/link.js';
import { Markdown, renderMarkdownInlines } from '../markdown/markdown.js';
import { markdownHooks } from '../markdown/markdown-hooks.js';
import { parseMarkdownInlines } from '../markdown/markdown-inlines.js';
import type { MarkdownRenderNode } from '../markdown/markdown-place.js';
import type { CommentTextProps } from './comment-text.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import { tokenizeComment } from './comment-text-tokens.js';
import { MentionChip } from './plain-comment-text.js';

type MarkdownCommentTextProps = CommentTextProps & { format: 'markdown' | 'markdown-inline' };

const externalUrl = /^https?:\/\//i;

/** Both Markdown modes use the same depth bound and the same rules for links and mentions. */
function createCommentRenderNode(
  { read, restore }: ReturnType<typeof tokenizeComment>,
  format: MarkdownCommentTextProps['format'],
  renderCard: CommentTextProps['renderCard'],
): MarkdownRenderNode {
  return (node, children, { isInteractive }) => {
    switch (node.type) {
      case 'text':
        return Array.from(read(node.text), (part, index) =>
          typeof part === 'string' ? (
            part
          ) : (
            <MentionChip
              key={index}
              segment={part}
              renderCard={isInteractive ? undefined : renderCard}
            />
          ),
        );
      case 'inlineCode':
        return format === 'markdown-inline' ? (
          <code>{restore(node.text)}</code>
        ) : (
          <code {...markdownHooks.slot('code')} dir="ltr">
            {restore(node.text)}
          </code>
        );
      case 'codeBlock': {
        const language = node.language ? restore(node.language) : null;
        return (
          <pre {...markdownHooks.slot('code-block', { language })} dir="ltr">
            <code>{restore(node.text)}</code>
          </pre>
        );
      }
      case 'link': {
        const href = restore(node.href);
        if (!isSafeUrl(href)) return children;
        const title = node.title ? restore(node.title) : undefined;
        return (
          <Link href={href} isExternal={externalUrl.test(href)} title={title}>
            {children}
          </Link>
        );
      }
      case 'image':
        return restore(node.alt);
      case 'heading':
        // A comment adds no headings to the page's outline.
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

export function MarkdownCommentText({
  text,
  format,
  parse,
  renderCard,
  className,
  ...rest
}: MarkdownCommentTextProps) {
  const tokens = useMemo(() => tokenizeComment(text, parse), [text, parse]);
  const inlines = useMemo(
    () => (format === 'markdown-inline' ? parseMarkdownInlines(tokens.source, new Map()) : null),
    [format, tokens],
  );
  const content = useMemo((): ReactNode => {
    const renderNode = createCommentRenderNode(tokens, format, renderCard);
    return inlines ? (
      renderMarkdownInlines(inlines, renderNode)
    ) : (
      <Markdown source={tokens.source} renderNode={renderNode} />
    );
  }, [format, inlines, renderCard, tokens]);
  return createElement(
    format === 'markdown' ? 'div' : 'span',
    { ...rest, ...hooks.root({ className, data: { format } }) },
    content,
  );
}
