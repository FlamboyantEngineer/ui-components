// Mention and command tokens in a text part: listed, split out of plain text, and carried through
// Markdown as markers that text nodes turn back into pills (specs/CHAT.md, UIC-CHAT-26.4).

import { requireDefined } from '../../utils/require-defined.js';
import { walkTree } from '../../utils/walk-tree.js';
import type { MarkdownNode } from '../markdown/markdown.js';
import { listMarkdownChildren } from '../markdown/markdown-words.js';
import {
  parseStreamingMarkdown,
  type StreamingMarkdownParse,
} from '../markdown/parse-streaming-markdown.js';
import type { ChatTextToken } from './chat-part.js';

/** A run of text, or a token by its position among the listed tokens. */
type TokenPiece = string | number;

// A marker is an interlinear annotation anchor, a key, a separator, the token's position and a
// terminator, which Markdown reads as ordinary text. Text may hold anchors too, so the key is one
// that follows no anchor in the text, as written or as Markdown reads it (entities decode): text
// cannot spell a marker's opening, and an anchor beside one cannot join it, since the opening holds
// only the one anchor. The key is the smallest number free, so it stays short however many anchors,
// and so however many tokens, the text holds.
const anchor = '\uFFF9';
const separator = '\uFFFA';
const markerEnd = '\uFFFB';

/** The opening of each marker of a source, as `writeTokenSource` chose it. */
export type TokenMarker = string;

/** A Markdown source with its tokens replaced by markers, and the opening they share. */
interface TokenSource {
  source: string;
  marker: TokenMarker;
}

const noTokens: ReadonlySet<number> = new Set();
const noKeys: ReadonlySet<string> = new Set();

function isWithin(token: ChatTextToken, length: number): boolean {
  const { start, end } = token;
  return (
    Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= length
  );
}

/** The tokens that lie within `text`, in order of their start, without any that overlap another. */
export function listTextTokens(
  text: string,
  tokens: readonly ChatTextToken[] | undefined,
): ChatTextToken[] {
  const sorted = (tokens ?? [])
    .filter((token) => isWithin(token, text.length))
    .sort((a, b) => a.start - b.start);
  const listed: ChatTextToken[] = [];
  for (const token of sorted) {
    const previous = listed.at(-1);
    if (!previous || token.start >= previous.end) listed.push(token);
  }
  return listed;
}

/** Splits `text` at the listed tokens, each token by its position in `tokens`. */
export function splitTextTokens(text: string, tokens: readonly ChatTextToken[]): TokenPiece[] {
  const pieces: TokenPiece[] = [];
  let from = 0;
  tokens.forEach((token, index) => {
    if (token.start > from) pieces.push(text.slice(from, token.start));
    pieces.push(index);
    from = token.end;
  });
  if (from < text.length) pieces.push(text.slice(from));
  return pieces;
}

/** Splits rendered text at its token markers. A marker of a token beyond `count` stays text. */
export function splitTokenMarkers(text: string, count: number, marker: TokenMarker): TokenPiece[] {
  const pieces: TokenPiece[] = [];
  let from = 0;
  for (const match of text.matchAll(new RegExp(`${marker}(\\d+)${markerEnd}`, 'g'))) {
    const index = Number(match[1]);
    if (index >= count) continue;
    if (match.index > from) pieces.push(text.slice(from, match.index));
    pieces.push(index);
    from = match.index + match[0].length;
  }
  if (from < text.length) pieces.push(text.slice(from));
  return pieces;
}

/** `text` with a marker in place of each token, except the `literal` ones, which keep their text. */
function writeTokenMarkers(
  text: string,
  tokens: readonly ChatTextToken[],
  { literal, marker }: { literal: ReadonlySet<number>; marker: TokenMarker },
): string {
  return splitTextTokens(text, tokens)
    .map((piece) => {
      if (typeof piece === 'string') return piece;
      const { start, end } = requireDefined(tokens[piece]);
      return literal.has(piece) ? text.slice(start, end) : `${marker}${piece}${markerEnd}`;
    })
    .join('');
}

/** What Markdown shows as written rather than as text: code, link targets and image attributes. */
function readLiteralText(node: MarkdownNode): string[] {
  switch (node.type) {
    case 'inlineCode':
    case 'codeBlock':
      return [node.text];
    case 'link':
      return [node.href, node.title ?? ''];
    case 'image':
      return [node.src, node.alt, node.title ?? ''];
    default:
      return [];
  }
}

interface BlockScan<T> {
  parse: StreamingMarkdownParse;
  settled: ReadonlySet<T>;
}

/**
 * A streaming parse reuses a prefix of complete blocks or starts over. Only the prefix's
 * findings can be kept. An entity in the last paragraph may still change as more text arrives.
 */
function scanBlocks<T>(
  source: string,
  previous: BlockScan<T> | undefined,
  inspect: (node: MarkdownNode, found: Set<T>) => void,
) {
  const parse = parseStreamingMarkdown(source, previous?.parse ?? null);
  const count = previous?.parse.settledBlocks.length ?? 0;
  const reused =
    count > 0 && parse.settledBlocks[count - 1] === previous?.parse.settledBlocks.at(-1);
  const settled = new Set<T>(reused ? previous?.settled : undefined);
  const added = parse.settledBlocks.slice(reused ? count : 0);
  for (const node of walkTree<MarkdownNode>(added, listMarkdownChildren)) inspect(node, settled);
  const all = new Set(settled);
  const tail = parse.document.children.slice(parse.settledBlocks.length);
  for (const node of walkTree<MarkdownNode>(tail, listMarkdownChildren)) inspect(node, all);
  return { prefix: { parse, settled }, all };
}

function collectMarkers(value: string, keys: Set<string>) {
  for (const [, key] of value.matchAll(/\uFFF9(\d+)\uFFFA/g)) keys.add(requireDefined(key));
}

function collectDecodedMarkers(node: MarkdownNode, keys: Set<string>) {
  if (node.type === 'text') collectMarkers(node.text, keys);
  else for (const value of readLiteralText(node)) collectMarkers(value, keys);
}

/** Keep a possible unfinished marker in the next scan, even between two digits of its key. */
function scanSource(source: string, previous: TokenSourceParses | undefined) {
  const from = previous?.resume ?? 0;
  const appended = source.slice(from);
  const keys = new Set(previous?.keys);
  collectMarkers(appended, keys);
  const unfinished = /\uFFF9\d*$/.exec(appended);
  const resume = unfinished ? from + unfinished.index : source.length;
  return { source, keys, resume };
}

function chooseMarker(raw: ReadonlySet<string>, decoded: ReadonlySet<string>): TokenMarker {
  let key = 0;
  while (raw.has(String(key)) || decoded.has(String(key))) key += 1;
  return `${anchor}${key}${separator}`;
}

interface TokenSourceParses {
  source: string;
  keys: ReadonlySet<string>;
  resume: number;
  marker: TokenMarker;
  /** Absent until the text holds a numeric entity. */
  text: BlockScan<string> | undefined;
  marked: BlockScan<number>;
}

/**
 * Mark tokens only in prose. A change of marker invalidates every earlier literal position, so
 * rebuild both scans in that case, just as for a replacement.
 */
export function writeTokenSource(
  text: string,
  tokens: readonly ChatTextToken[],
  previous?: TokenSourceParses | null,
): TokenSource & { parses: TokenSourceParses | null } {
  if (tokens.length === 0) return { source: text, marker: `${anchor}0${separator}`, parses: null };
  const base = previous && text.startsWith(previous.source) ? previous : undefined;
  const raw = scanSource(text, base);
  // Only a numeric entity gives an anchor the raw text does not hold, so other text needs no parse.
  const decoded = text.includes('&#')
    ? scanBlocks(text, base?.text, collectDecodedMarkers)
    : undefined;
  const marker = chooseMarker(raw.keys, decoded?.all ?? noKeys);
  if (base && marker !== base.marker) return writeTokenSource(text, tokens);

  const marked = writeTokenMarkers(text, tokens, { literal: noTokens, marker });
  const literals = scanBlocks<number>(marked, base?.marked, (node, found) => {
    for (const value of readLiteralText(node)) {
      for (const piece of splitTokenMarkers(value, tokens.length, marker)) {
        if (typeof piece === 'number') found.add(piece);
      }
    }
  });
  const source =
    literals.all.size === 0
      ? marked
      : writeTokenMarkers(text, tokens, { literal: literals.all, marker });
  return {
    source,
    marker,
    parses: { ...raw, marker, text: decoded?.prefix, marked: literals.prefix },
  };
}
