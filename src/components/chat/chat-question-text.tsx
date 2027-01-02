'use client';

// A question's text as Markdown: its title, the blocks after it, and its words.

import { createContext, type ReactNode, use, useMemo } from 'react';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import {
  Markdown,
  type MarkdownDocument,
  parseMarkdown,
  readMarkdownWords,
  renderMarkdownInlines,
} from '../markdown/markdown.js';
import type { MarkdownParseOptions } from '../markdown/markdown-inlines.js';

/** How a card's texts read and show. */
interface QuestionMarkdownOptions {
  /** How their images show: as links, unless the host lets them load. */
  images: MarkupImagePolicy;
  /** What a parse of their Markdown adds: web addresses and host schemes as links. */
  parse: MarkdownParseOptions;
}

const noParseOptions: MarkdownParseOptions = {};

export const QuestionMarkdownContext = createContext<QuestionMarkdownOptions>({
  images: 'link',
  parse: noParseOptions,
});

const noSchemes: readonly string[] = [];

/** A card's Markdown options from its props, the same object while they are. */
export function useQuestionMarkdown(
  images: MarkupImagePolicy,
  webLinks: boolean,
  linkSchemes: readonly string[] | undefined,
): QuestionMarkdownOptions {
  const schemes = useStableArray(linkSchemes ?? noSchemes);
  return useMemo(
    () => ({ images, parse: { webLinks, linkSchemes: schemes } }),
    [images, webLinks, schemes],
  );
}

/** The parse options of the card around, the same object while the card's are. */
export function useQuestionParse(): MarkdownParseOptions {
  return use(QuestionMarkdownContext).parse;
}

/** Blocks of a card's text, their images by the card's policy. */
export function QuestionMarkdown({ source }: { source: string | MarkdownDocument }) {
  const { images, parse } = use(QuestionMarkdownContext);
  return (
    <Markdown
      source={source}
      images={images}
      webLinks={parse.webLinks}
      linkSchemes={parse.linkSchemes}
    />
  );
}

/** Inline elements of a card's text, their images by the card's policy. */
function QuestionInlines({ nodes }: { nodes: Parameters<typeof renderMarkdownInlines>[0] }) {
  return renderMarkdownInlines(nodes, undefined, use(QuestionMarkdownContext).images);
}

/** A question read as Markdown. */
interface QuestionText {
  /**
   * The opening paragraph or heading as inline elements, which can sit in a legend or a term; the
   * whole question when it opens with another block.
   */
  title: ReactNode;
  /** The blocks after the title, or `null` when there are none. */
  body: MarkdownDocument | null;
  /** The title's words without their formatting, which name the card and a free-text field. */
  words: string;
}

/**
 * Reads a question as Markdown: an opening paragraph or heading is its title and the blocks after
 * it its body; a question that opens with another block, such as a list, is all title. Raw HTML
 * stays text, as in every `Markdown`.
 */
export function readQuestionText(
  question: string,
  parse: MarkdownParseOptions = noParseOptions,
): QuestionText {
  const document = parseMarkdown(question, parse);
  const [first, ...rest] = document.children;
  if (first?.type !== 'paragraph' && first?.type !== 'heading') {
    return {
      title: <QuestionMarkdown source={document} />,
      body: null,
      words: readMarkdownWords(document.children),
    };
  }
  return {
    title: <QuestionInlines nodes={first.children} />,
    body: rest.length > 0 ? { type: 'document', children: rest } : null,
    words: readMarkdownWords(first.children),
  };
}

/**
 * An option's description as Markdown: one paragraph as inline elements, which fit the line under
 * the label, and several blocks as a `Markdown` block.
 */
export function renderOptionDescription(
  description: string,
  parse: MarkdownParseOptions = noParseOptions,
): ReactNode {
  const document = parseMarkdown(description, parse);
  const [first, ...rest] = document.children;
  return first?.type === 'paragraph' && rest.length === 0 ? (
    <QuestionInlines nodes={first.children} />
  ) : (
    <QuestionMarkdown source={document} />
  );
}
