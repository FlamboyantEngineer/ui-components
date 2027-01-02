'use client';
import { Fragment, type ReactNode, useMemo, useState } from 'react';
import type { MathRenderer } from '../../core/math-renderer.js';
import type { MarkupImagePolicy } from '../../utils/markup.js';
import { MathText } from '../../utils/math-text.js';
import { requireDefined } from '../../utils/require-defined.js';
import { useLatest } from '../../utils/use-latest.js';
import { isSameArray, useStableArray } from '../../utils/use-stable-array.js';
import { createCodeBlockOverride } from '../code-block/code-block.js';
import { Markdown, type MarkdownNode, renderMarkdownInlines } from '../markdown/markdown.js';
import type { MarkdownNodePlace, MarkdownRenderNode } from '../markdown/markdown-place.js';
import { linkWebAddresses } from '../markdown/markdown-web-links.js';
import {
  MessageReference,
  type MessageReferenceData,
  type MessageReferencePresentation,
  type MessageReferenceResolver,
} from '../message-composer/message-composer.js';
import { TextMatch } from '../text-match/text-match.js';
import type {
  ChatCodePart,
  ChatPart,
  ChatTextFormat,
  ChatTextPart,
  ChatTextToken,
} from './chat-part.js';
import { chatPartsHooks as hooks } from './chat-parts-hooks.js';
import { createCitationOverride } from './chat-sources.js';
import { readMathToken, withMathTokens } from './chat-text-math.js';
import {
  listTextTokens,
  splitTextTokens,
  splitTokenMarkers,
  type TokenMarker,
  writeTokenSource,
} from './chat-text-tokens.js';

interface ChatTextPartViewProps {
  part: ChatTextPart;
  format: ChatTextFormat;
  /** Markdown text reads `$…$` and `$$…$$` as math. */
  math: boolean;
  /** Typesets the math; without it math shows as its source. */
  renderMath: MathRenderer | undefined;
  /** The message's Markdown overrides, stable across renders. */
  renderNode: MarkdownRenderNode;
  /** Whether the text's images load or show as links. */
  images: MarkupImagePolicy;
  /** Web addresses written as plain text become links. */
  webLinks: boolean;
  /** The host's own link schemes kept in Markdown text. */
  linkSchemes: readonly string[];
  /** Every line break of Markdown text is one. */
  lineBreaks: boolean;
  /** How a record reference's chip shows its record. */
  getReference?: MessageReferenceResolver | undefined;
}

interface TokenPillProps {
  token: ChatTextToken;
  getReference: MessageReferenceResolver | undefined;
  /** The pill sits inside a link or a task label, where its chip must not be a link. */
  isInteractivePlace?: boolean | undefined;
}

/** How a reference chip shows: the host's presentation, without its link inside another control. */
function toPresentation(
  presentation: MessageReferencePresentation | undefined,
  isInteractivePlace: boolean,
): MessageReferencePresentation | undefined {
  if (!presentation || !isInteractivePlace) return presentation;
  const {
    href: _href,
    isExternal: _isExternal,
    links: _links,
    preview: _preview,
    ...shown
  } = presentation;
  return shown;
}

/**
 * A token's pill: its label, or a record reference's chip, which is not a link inside a link or a
 * task label.
 */
function TokenPill({ token, getReference, isInteractivePlace = false }: TokenPillProps) {
  const { id, label, recordType } = token;
  const reference: MessageReferenceData = { id, label };
  if (recordType !== undefined) reference.recordType = recordType;
  return (
    <span {...hooks.slot('token', { kind: token.kind })}>
      {token.kind === 'reference' ? (
        <MessageReference
          label={label}

          {...toPresentation(getReference?.(reference), isInteractivePlace)}
        />
      ) : (
        <TextMatch>{label}</TextMatch>
      )}
    </span>
  );
}

/** A line of plain text, its web addresses links when `webLinks` is on (UIC-CHAT-26.8). */
function PlainLine({ line, webLinks }: { line: string; webLinks: boolean }) {
  if (!webLinks) return <TextMatch>{line}</TextMatch>;
  return renderMarkdownInlines(linkWebAddresses([{ type: 'text', text: line }]));
}

function PlainLines({ text, webLinks }: { text: string; webLinks: boolean }) {
  return text.split('\n').map((line, index) => (
    <Fragment key={index}>
      {index > 0 ? <br /> : null}
      <PlainLine line={line} webLinks={webLinks} />
    </Fragment>
  ));
}

function PlainText({
  part,
  getReference,
  webLinks,
}: Pick<ChatTextPartViewProps, 'part' | 'getReference' | 'webLinks'>) {
  const tokens = listTextTokens(part.text, part.tokens);
  return (
    <div {...hooks.slot('text', { format: 'plain' })}>
      {splitTextTokens(part.text, tokens).map((piece, at) =>
        typeof piece === 'number' ? (
          <TokenPill key={at} token={requireDefined(tokens[piece])} getReference={getReference} />
        ) : (
          <PlainLines key={at} text={piece} webLinks={webLinks} />
        ),
      )}
    </div>
  );
}

/**
 * Draws the token markers in text nodes as pills, or as math for math tokens, and hands everything
 * else to `renderNode`.
 */
function createTokenOverride({
  tokens,
  marker,
  renderNode,
  getReference,
  renderMath,
}: {
  tokens: readonly ChatTextToken[];
  marker: TokenMarker;
  renderNode: MarkdownRenderNode;
  getReference: MessageReferenceResolver | undefined;
  renderMath: MathRenderer | undefined;
}): MarkdownRenderNode {
  const pill = (token: ChatTextToken, key: number, isInteractivePlace: boolean) => {
    const atom = readMathToken(token);
    return atom ? (
      <MathText key={key} atom={atom} renderer={renderMath} hooks={hooks} />
    ) : (
      <TokenPill
        key={key}
        token={token}
        getReference={getReference}
        isInteractivePlace={isInteractivePlace}
      />
    );
  };
  return (node, children, place) => {
    if (node.type !== 'text') return renderNode(node, children, place);
    const pieces = splitTokenMarkers(node.text, tokens.length, marker);
    if (pieces.every((piece) => typeof piece === 'string'))
      return renderNode(node, children, place);
    return pieces.map((piece, at) =>
      typeof piece === 'number' ? (
        pill(requireDefined(tokens[piece]), at, place.isInteractive)
      ) : (
        <Fragment key={at}>
          {renderNode({ type: 'text', text: piece }, null, place) ?? <TextMatch>{piece}</TextMatch>}
        </Fragment>
      ),
    );
  };
}

const noTokens: readonly ChatTextToken[] = [];

/**
 * The text's tokens and its Markdown source with their markers. A text that grows continues the
 * previous analysis, parsing only its unsettled end, and the tokens keep their identity while they
 * stay the same, so a streamed reply keeps its settled blocks.
 */
function useTokenSource(text: string, partTokens: readonly ChatTextToken[]) {
  const [placed, setPlaced] = useState<{
    text: string;
    partTokens: readonly ChatTextToken[];
    tokens: readonly ChatTextToken[];
    written: ReturnType<typeof writeTokenSource>;
  } | null>(null);
  if (placed?.text === text && placed.partTokens === partTokens) return placed;
  const listed = listTextTokens(text, partTokens);
  const tokens = placed && isSameArray(placed.tokens, listed) ? placed.tokens : listed;
  const written = writeTokenSource(text, tokens, placed?.written.parses);
  const next = { text, partTokens, tokens, written };
  setPlaced(next);
  return next;
}

/**
 * The host's tokens, by content so a host that rebuilds the array each render keeps the overrides,
 * with a token for each math span when `math` is on.
 */
function usePartTokens(text: string, tokens: readonly ChatTextToken[] | undefined, math: boolean) {
  const hostTokens = useStableArray(tokens ?? noTokens);
  const [found, setFound] = useState<{
    text: string;
    hostTokens: readonly ChatTextToken[];
    tokens: readonly ChatTextToken[];
  } | null>(null);
  if (!math) return hostTokens;
  if (found?.text === text && found.hostTokens === hostTokens) return found.tokens;
  const listed = withMathTokens(text, hostTokens, found?.tokens);
  const next = found && isSameArray(found.tokens, listed) ? found.tokens : listed;
  setFound({ text, hostTokens, tokens: next });
  return next;
}

function MarkdownText({
  part,
  math,
  renderMath,
  renderNode,
  images,
  webLinks,
  linkSchemes,
  lineBreaks,
  getReference,
}: Omit<ChatTextPartViewProps, 'format'>) {
  const partTokens = usePartTokens(part.text, part.tokens, math);
  const { tokens, written } = useTokenSource(part.text, partTokens);
  const { marker } = written;
  const nodeRenderer = useMemo(
    () =>
      tokens.length === 0
        ? renderNode
        : createTokenOverride({ tokens, marker, renderNode, getReference, renderMath }),
    [tokens, marker, renderNode, getReference, renderMath],
  );
  return (
    <Markdown
      source={written.source}
      isStreaming={part.status === 'streaming'}
      renderNode={nodeRenderer}
      images={images}
      webLinks={webLinks}
      linkSchemes={linkSchemes}
      lineBreaks={lineBreaks}
      className={hooks.slotClass('text')}
      data-format="markdown"
    />
  );
}

/** A text part, as Markdown or as plain text. */
export function ChatTextPartView({ format, ...props }: ChatTextPartViewProps) {
  return format === 'plain' ? (
    <PlainText part={props.part} getReference={props.getReference} webLinks={props.webLinks} />
  ) : (
    <MarkdownText {...props} />
  );
}

/**
 * The message's Markdown overrides: fenced code as `CodeBlock` (with Apply when `onApplyCode` is
 * given) and `[n]` markers as citations of the sources of its `sources` parts. They stay the same
 * while the sources and the presence of `onApplyCode` do, so streaming keeps finished blocks.
 */
export function usePartsRenderNode(
  parts: readonly ChatPart[],
  onApplyCode: ((code: string, part: ChatCodePart) => void) | undefined,
): MarkdownRenderNode {
  const sources = useStableArray(
    parts.flatMap((part) => (part.type === 'sources' ? part.sources : [])),
  );
  const latestApply = useLatest(onApplyCode);
  const hasApply = onApplyCode !== undefined;
  return useMemo(() => {
    const code = createCodeBlockOverride({
      onApply: hasApply
        ? (value, language) =>
            latestApply.current?.(value, {
              type: 'code',
              code: value,
              language: language ?? undefined,
            })
        : undefined,
    });
    const cite = createCitationOverride(sources);
    return (node: MarkdownNode, children: ReactNode, place: MarkdownNodePlace) =>
      code(node) ?? cite(node, children, place);
  }, [sources, hasApply, latestApply]);
}
