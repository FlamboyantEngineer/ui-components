'use client';

import { createElement, type ReactNode, useMemo } from 'react';
import { useMathRenderer } from '../../core/provider.js';
import { MathText } from '../../utils/math-text.js';
import { defaultUrlSchemes, isExternalUrl, isSafeUrl } from '../../utils/safe-url.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { Link } from '../link/link.js';
import { Markdown, MarkdownCodeFrame, renderMarkdownInlines } from '../markdown/markdown.js';
import { markdownHooks } from '../markdown/markdown-hooks.js';
import { parseMarkdownInlines } from '../markdown/markdown-inlines.js';
import type { MarkdownRenderNode } from '../markdown/markdown-place.js';
import { parseMarkdownBlocks } from '../markdown/parse-markdown.js';
import { splitCommentMath } from './comment-math.js';
import type { CommentTextProps } from './comment-text.js';
import { commentTextHooks as hooks } from './comment-text-hooks.js';
import { CommentGalleryScope, CommentImage, renderCommentParts } from './comment-text-images.js';
import { tokenizeComment } from './comment-text-tokens.js';
import { MentionChip } from './plain-comment-text.js';

type MarkdownCommentTextProps = CommentTextProps & { format: 'markdown' | 'markdown-inline' };

/** No schemes beside the default ones. */
const noSchemes: readonly string[] = [];

/** Both Markdown modes use the same depth bound and the same rules for links and mentions. */
function createCommentRenderNode(
  { read, restore }: ReturnType<typeof tokenizeComment>,
  {
    format,
    renderCard,
    images,
    renderMath,
    schemes,
  }: Pick<MarkdownCommentTextProps, 'format' | 'renderCard' | 'images' | 'renderMath'> & {
    schemes: readonly string[];
  },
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
        return <MarkdownCodeFrame language={language}>{restore(node.text)}</MarkdownCodeFrame>;
      }
      case 'link': {
        if (isInteractive) return children;
        const href = restore(node.href);
        if (!isSafeUrl(href, schemes)) return children;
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
  webLinks = false,
  linkSchemes,
  className,
  ...rest
}: MarkdownCommentTextProps) {
  const hostSchemes = useStableArray(linkSchemes ?? noSchemes);
  const providerRenderMath = useMathRenderer();
  const renderMath = renderMathProp ?? providerRenderMath;
  const readsImages = images !== undefined;
  const parsed = useMemo(() => {
    const tokens = tokenizeComment(text, parse, {
      readsImages,
      splitMath: math ? splitCommentMath : undefined,
    });
    const options = { tokens, webLinks, linkSchemes: hostSchemes };
    if (format === 'markdown-inline') {
      return { tokens, inlines: parseMarkdownInlines(tokens.source, new Map(), options) };
    }
    const children = parseMarkdownBlocks(tokens.source, [], options).blocks;
    return { tokens, document: { type: 'document', children } as const };
  }, [format, parse, text, readsImages, math, webLinks, hostSchemes]);
  const content = useMemo((): ReactNode => {
    const renderNode = createCommentRenderNode(parsed.tokens, {
      format,
      renderCard,
      images,
      renderMath,
      schemes:
        hostSchemes.length === 0 ? defaultUrlSchemes : [...defaultUrlSchemes, ...hostSchemes],
    });
    return parsed.inlines ? (
      renderMarkdownInlines(parsed.inlines, renderNode)
    ) : (
      <Markdown source={parsed.document} renderNode={renderNode} />
    );
  }, [format, parsed, renderCard, images, renderMath, hostSchemes]);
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
