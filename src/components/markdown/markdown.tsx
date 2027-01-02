'use client';

import { type ReactNode, useMemo, useState } from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { useMarkdownBlocks } from './markdown-block-cache.js';
import { listMarkdownHeadings } from './markdown-headings.js';
import { markdownHooks as hooks } from './markdown-hooks.js';
import type { MarkdownParseOptions } from './markdown-inlines.js';
import type { MarkdownDocument, MarkdownInline } from './markdown-nodes.js';
import type { MarkdownRenderNode } from './markdown-place.js';
import { renderMarkdownNodes } from './markdown-render.js';
import { prepareStreamingMarkdown } from './markdown-streaming.js';
import { parseMarkdown } from './parse-markdown.js';
import { parseStreamingMarkdown, type StreamingMarkdownParse } from './parse-streaming-markdown.js';

export { MarkdownCodeFrame } from './markdown-code-frame.js';
export type { MarkdownBlock, MarkdownDocument, MarkdownNode } from './markdown-nodes.js';
export { readMarkdownWords } from './markdown-words.js';
export { parseMarkdown } from './parse-markdown.js';

export interface MarkdownProps extends RefProps<HTMLDivElement>, BaseProps {
  /** Markdown text, or a document `parseMarkdown` returned, to share one parse with an outline. */
  source: string | MarkdownDocument;
  /** Gives headings `id`s: this prefix and the heading's slug. Without it headings have no id. */
  headingIdPrefix?: string | undefined;
  /**
   * Replaces a node's rendering: receives the node, its rendered children (`null` for nodes without
   * children) and where it renders (inside a link or a task label). Return `undefined` to keep the
   * default rendering, `null` to render nothing.
   */
  renderNode?: MarkdownRenderNode | undefined;
  /**
   * How images show. `show` (the default) loads each from its source, without a referrer and
   * lazily. `link` loads nothing: each image is a link to its source named by its text, for
   * content from an untrusted writer whose images could track who reads it.
   */
  images?: MarkupImagePolicy | undefined;
  /**
   * The source is still arriving: incomplete syntax at its end renders as it will once complete,
   * and finished blocks keep their elements. Keep `renderNode` stable while streaming.
   */
  isStreaming?: boolean | undefined;
  /**
   * Makes each web address written as plain text (`https://…`, `www.…`) a link of the same words.
   * Authored links, code and images stay as written. Ignored for a document already parsed.
   */
  webLinks?: boolean | undefined;
  /**
   * Keeps links of the host's own schemes (such as `app` for `app:settings`) beside `http`,
   * `https`, `mailto` and `tel`. Ignored for a document already parsed.
   */
  linkSchemes?: readonly string[] | undefined;
  /**
   * Makes each line break inside a paragraph, a heading or a list item a line break, for text a
   * person typed line by line. Without it a single line break is a space, as Markdown says.
   * Ignored for a document already parsed.
   */
  lineBreaks?: boolean | undefined;
}

/**
 * The document to draw: the given one, the parsed source, or while streaming, the source parsed
 * from where the previous parse stopped settling.
 */
/** No heading ids, for a document whose headings have none. */
const noHeadings: readonly string[] = [];

/** No schemes beside the default ones. */
const noSchemes: readonly string[] = [];

function useMarkdownDocument(
  source: MarkdownProps['source'],
  isStreaming: boolean,
  options: MarkdownParseOptions,
): MarkdownDocument {
  const [streamed, setStreamed] = useState<{
    text: string;
    options: MarkdownParseOptions;
    parse: StreamingMarkdownParse;
  } | null>(null);
  const parsed = useMemo(
    () => (typeof source === 'string' && !isStreaming ? parseMarkdown(source, options) : null),
    [source, isStreaming, options],
  );
  if (typeof source !== 'string') return source;
  if (parsed) return parsed;
  const isSame = streamed?.options === options;
  if (isSame && streamed.text === source) return streamed.parse.document;
  // A change of options parses the source again from its start.
  const previous = isSame ? streamed.parse : null;
  const parse = parseStreamingMarkdown(prepareStreamingMarkdown(source), previous, options);
  setStreamed({ text: source, options, parse });
  return parse.document;
}

/**
 * Renders Markdown as React elements: headings, paragraphs, lists and task lists, block quotes,
 * code, tables through `ProseTable`, links through `Link` and text through `TextMatch`. Raw HTML
 * shows as text. While `isStreaming`, the end of the source renders as it will once complete and
 * finished blocks are not rendered again.
 */
export function Markdown({
  ref,
  source,
  headingIdPrefix,
  renderNode,
  images = 'show',
  isStreaming = false,
  webLinks = false,
  linkSchemes,
  lineBreaks = false,
  className,
  id,
  ...rest
}: MarkdownProps) {
  const schemes = useStableArray(linkSchemes ?? noSchemes);
  const options = useMemo(
    () => ({ webLinks, linkSchemes: schemes, lineBreaks }),
    [webLinks, schemes, lineBreaks],
  );
  const tree = useMarkdownDocument(source, isStreaming, options);
  // The ids by content, so the blocks keep their context while the headings stay the same. Only
  // links to a fragment read them, and only with a prefix, so without one they are never listed.
  const headings = useStableArray(
    useMemo(
      () =>
        headingIdPrefix === undefined
          ? noHeadings
          : listMarkdownHeadings(tree).map((heading) => heading.id),
      [tree, headingIdPrefix],
    ),
  );
  const context = useMemo(
    () => ({ renderNode, headingIdPrefix, headingIds: new Set(headings), images }),
    [renderNode, headingIdPrefix, headings, images],
  );
  const blocks = useMarkdownBlocks(tree.children, context, isStreaming);
  return (
    <div
      ref={ref}
      {...hooks.root({ className, props: rest, data: { streaming: isStreaming } })}
      id={id}
    >
      {blocks}
    </div>
  );
}

/**
 * Inline nodes as a paragraph renders them, for a caller that draws them where blocks cannot go,
 * such as a fieldset's legend.
 */
export function renderMarkdownInlines(
  nodes: readonly MarkdownInline[],
  renderNode?: MarkdownRenderNode,
  images: MarkupImagePolicy = 'show',
): ReactNode[] {
  const context = { renderNode, headingIdPrefix: undefined, images };
  return renderMarkdownNodes(nodes, { ...context, headingIds: new Set() });
}
