'use client';

import { createElement, type ReactNode, useMemo, useRef } from 'react';
import { useMathRenderer } from '../../core/provider.js';
import { isExternalUrl, isSafeUrl } from '../../utils/safe-url.js';
import { useScrollOverflow } from '../../utils/use-scroll-overflow.js';
import { Link } from '../link/link.js';
import { Markdown, renderMarkdownInlines } from '../markdown/markdown.js';
import { markdownHooks } from '../markdown/markdown-hooks.js';
import { parseMarkdownInlines } from '../markdown/markdown-inlines.js';
import type { MarkdownRenderNode } from '../markdown/markdown-place.js';
import { parseMarkdownBlocks } from '../markdown/parse-markdown.js';
import { splitCommentMath } from './comment-math.js';
import { MathText } from '../../utils/math-text.js';
import type { CommentTextProps } from './comment-text.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import { CommentGalleryScope, CommentImage, renderCommentParts } from './comment-text-images.js';
import { tokenizeComment } from './comment-text-tokens.js';
import { MentionChip } from './plain-comment-text.js';

type MarkdownCommentTextProps = CommentTextProps & { format: 'markdown' | 'markdown-inline' };

/** A code block that scrolls inside the comment can be scrolled by keyboard too. */
function CommentCodeBlock({ text, language }: { text: string; language: string | null }) {
  const ref = useRef<HTMLPreElement>(null);
  const overflowing = useScrollOverflow(ref);
  return (
    <pre
      {...markdownHooks.slot('code-block', { language })}
      ref={ref}
      tabIndex={overflowing ? 0 : undefined}
      dir="ltr"
    >
      <code>{text}</code>
    </pre>
  );
}

/** Both Markdown modes use the same depth bound and the same rules for links and mentions. */
function createCommentRenderNode(
  { read, restore }: ReturnType<typeof tokenizeComment>,
  {
    format,
    renderCard,
    images,
    renderMath,
  }: Pick<MarkdownCommentTextProps, 'format' | 'renderCard' | 'images' | 'renderMath'>,
): MarkdownRenderNode {
  return (node, children, { isInteractive }) => {
    switch (node.type) {
      case 'text':
        return renderCommentParts(read(node.text), {
          text: (text) => text,
          mention: (segment, key) =>
            segment.kind === 'math' ? (
              <MathText key={key} atom={segment} renderer={renderMath} hooks={hooks} />
            ) : (
              <MentionChip
                key={key}
                segment={segment}
                renderCard={isInteractive ? undefined : renderCard}
              />
            ),
          image: (image, placement) =>
            images ? (
              <CommentImage
                key={`image-${image.index}`}
                image={image}
                index={image.index}
                placement={placement}
                resolve={images.resolve}
                isInteractive={isInteractive}
              />
            ) : (
              image.alt
            ),
        });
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
        return <CommentCodeBlock text={restore(node.text)} language={language} />;
      }
      case 'link': {
        if (isInteractive) return children;
        const href = restore(node.href);
        if (!isSafeUrl(href)) return children;
        const title = node.title ? restore(node.title) : undefined;
        return (
          <Link href={href} isExternal={isExternalUrl(href)} title={title}>
            {children}
          </Link>
        );
      }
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
  images,
  math = true,
  renderMath: renderMathProp,
  className,
  ...rest
}: MarkdownCommentTextProps) {
  const providerRenderMath = useMathRenderer();
  const renderMath = renderMathProp ?? providerRenderMath;
  const readsImages = images !== undefined;
  const parsed = useMemo(() => {
    const tokens = tokenizeComment(text, parse, {
      readsImages,
      splitMath: math ? splitCommentMath : undefined,
    });
    if (format === 'markdown-inline') {
      return { tokens, inlines: parseMarkdownInlines(tokens.source, new Map(), tokens) };
    }
    const children = parseMarkdownBlocks(tokens.source, [], tokens).blocks;
    return { tokens, document: { type: 'document', children } as const };
  }, [format, parse, text, readsImages, math]);
  const content = useMemo((): ReactNode => {
    const renderNode = createCommentRenderNode(parsed.tokens, {
      format,
      renderCard,
      images,
      renderMath,
    });
    return parsed.inlines ? (
      renderMarkdownInlines(parsed.inlines, renderNode)
    ) : (
      <Markdown source={parsed.document} renderNode={renderNode} />
    );
  }, [format, parsed, renderCard, images, renderMath]);
  const root = createElement(
    format === 'markdown' ? 'div' : 'span',
    { ...rest, ...hooks.root({ className, data: { format } }) },
    content,
  );
  if (parsed.tokens.images.length === 0) return root;
  return (
    <CommentGalleryScope images={parsed.tokens.images} resolve={images?.resolve}>
      {root}
    </CommentGalleryScope>
  );
}
