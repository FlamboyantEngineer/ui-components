// The inline parser: text, escapes, entities, code spans, emphasis, strikethrough, links, images,
// autolinks and line breaks, with CommonMark's delimiter and bracket rules (specs/MARKDOWN.md).

import { decodeEntities } from '../../utils/markup.js';
import { requireDefined } from '../../utils/require-defined.js';
import { defaultUrlSchemes, isSafeUrl } from '../../utils/safe-url.js';
import {
  type Bracket,
  type Item,
  itemText,
  resolveEmphasis,
  toNodes,
} from './markdown-emphasis.js';
import { toPlainText } from './markdown-headings.js';
import {
  type CodeRuns,
  fitsLinkLabel,
  indexCodeRuns,
  isEscapable,
  type LinkTarget,
  normalizeLabel,
  readAutolink,
  readCodeSpan,
  readFlanking,
  readLinkLabel,
  readLinkTarget,
  runEnd,
} from './markdown-inline-syntax.js';
import { lineContentEnd } from './markdown-lines.js';
import type { MarkdownInline } from './markdown-nodes.js';
import { linkWebAddresses } from './markdown-web-links.js';

/** Link reference definitions by normalized label. */
type MarkdownDefinitions = ReadonlyMap<string, Omit<LinkTarget, 'end'>>;

/** A caller may protect inline tokens from Markdown syntax. References match their stored text,
 * and image descriptions become literal text, even when their destination is rejected. */
export interface MarkdownTokens {
  restore: (value: string) => string;
  literal: (value: string) => string;
}

/** What a parse of Markdown adds to CommonMark (UIC-MARKDOWN-1.15 to 1.17). */
export interface MarkdownParseOptions {
  /** Makes each web address written as plain text a link of the same words. */
  webLinks?: boolean | undefined;
  /** Schemes of the host's own links kept beside `http`, `https`, `mailto` and `tel`. */
  linkSchemes?: readonly string[] | undefined;
  /** Makes each line break inside a paragraph, a heading or a list item a line break. */
  lineBreaks?: boolean | undefined;
}

/** The options of a parse and the tokens a caller protects from Markdown syntax. */
export interface MarkdownInlineOptions extends MarkdownParseOptions {
  tokens?: MarkdownTokens | undefined;
}

interface OpenBracket {
  bracket: Bracket;
  at: number;
  /** An image's contents become plain alt text, so links there don't close outer links. */
  activeDepth: number;
}

interface InlineState {
  tokens: MarkdownTokens | undefined;
  /** The schemes a link may have. */
  schemes: readonly string[];
  /** Every line break is a hard one (UIC-MARKDOWN-1.17). */
  lineBreaks: boolean;
  text: string;
  at: number;
  items: Item[];
  /** The open brackets, innermost last, with their item positions. */
  brackets: OpenBracket[];
  /** Brackets below this depth are inactive: a link closed above them. */
  activeDepth: number;
  buffer: string;
  definitions: MarkdownDefinitions;
  /** The text's backtick runs, indexed when the first one is read. */
  codeRuns: CodeRuns | null;
}

const imageSchemes = ['http', 'https'];
const entity = /^&(?:#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});/i;

function skipSpaces(text: string, at: number): number {
  return runEnd(text, at, ' ');
}

function flush(state: InlineState): void {
  if (!state.buffer) return;
  state.items.push({ kind: 'node', node: { type: 'text', text: state.buffer } });
  state.buffer = '';
}

function push(state: InlineState, node: MarkdownInline, end: number): true {
  flush(state);
  state.items.push({ kind: 'node', node });
  state.at = end;
  return true;
}

function readDelimiter(state: InlineState): boolean {
  const { text, at } = state;
  const char = requireDefined(text[at]);
  const end = runEnd(text, at, char);
  // Three tildes strike nothing, and neither does a single one before `{`: `~{RESET}` is a name
  // with a bar over it (UIC-MARKDOWN-1.10).
  if (char === '~' && (end - at > 2 || (end - at === 1 && text[end] === '{'))) {
    state.buffer += text.slice(at, end);
    state.at = end;
    return true;
  }
  flush(state);
  const count = end - at;
  state.items.push({
    kind: 'delimiter',
    char,
    count,
    original: count,
    ...readFlanking(text, at, end),
  });
  state.at = end;
  return true;
}

/** The target after a closing bracket: inline, full, collapsed or shortcut reference. */
function readBracketTarget(state: InlineState, bracket: Bracket): LinkTarget | null {
  const { text, at } = state;
  const after = at + 1;
  if (text[after] === '(') {
    const inline = readLinkTarget(text, after);
    if (inline) return inline;
  }
  if (state.definitions.size === 0) return null;
  const reference = text[after] === '[' ? readLinkLabel(text, after) : null;
  if (!reference?.label.trim() && !fitsLinkLabel(text, bracket.start, at)) return null;
  const label = reference?.label.trim() ? reference.label : text.slice(bracket.start, at);
  const definition = state.definitions.get(normalizeLabel(state.tokens?.restore(label) ?? label));
  return definition ? { ...definition, end: reference?.end ?? after } : null;
}

/** Link or image nodes for a closed bracket; an unsafe URL leaves its content as plain nodes. */
function createLinkNodes(
  state: InlineState,
  open: OpenBracket,
  target: LinkTarget,
): MarkdownInline[] {
  const inner = state.items.splice(open.at + 1);
  const children = toNodes(resolveEmphasis(inner));
  const { href, title } = target;
  if (open.bracket.isImage) {
    const alt = toPlainText(children);
    if (state.tokens) return [{ type: 'text', text: state.tokens.literal(alt) }];
    return isSafeUrl(href, imageSchemes)
      ? [{ type: 'image', src: href, alt, title }]
      : [{ type: 'text', text: alt }];
  }
  return isSafeUrl(href, state.schemes) ? [{ type: 'link', href, title, children }] : children;
}

function closeBracket(state: InlineState): boolean {
  flush(state);
  const { items, brackets } = state;
  const open = brackets.pop();
  if (!open) return false;
  const { bracket, at } = open;
  const isActive = bracket.isImage || brackets.length >= state.activeDepth;
  state.activeDepth = Math.min(state.activeDepth, brackets.length);
  const target = isActive ? readBracketTarget(state, bracket) : null;
  if (!target) {
    items[at] = { kind: 'node', node: { type: 'text', text: itemText(bracket) } };
    return false;
  }
  const nodes = createLinkNodes(state, open, target);
  items.pop();
  for (const node of nodes) items.push({ kind: 'node', node });
  state.activeDepth = bracket.isImage ? open.activeDepth : brackets.length;
  state.at = target.end;
  return true;
}

function readBackslash(state: InlineState): boolean {
  const next = state.text[state.at + 1];
  if (next === '\n')
    return push(state, { type: 'lineBreak' }, skipSpaces(state.text, state.at + 2));
  if (!isEscapable(next)) return false;
  state.buffer += next;
  state.at += 2;
  return true;
}

function readBackticks(state: InlineState): boolean {
  state.codeRuns ??= indexCodeRuns(state.text);
  const span = readCodeSpan(state.text, state.at, state.codeRuns);
  if (span) return push(state, { type: 'inlineCode', text: span.text }, span.end);
  const end = runEnd(state.text, state.at, '`');
  state.buffer += state.text.slice(state.at, end);
  state.at = end;
  return true;
}

function readAngle(state: InlineState): boolean {
  const link = readAutolink(state.text, state.at);
  if (!link) return false;
  const label = { type: 'text', text: link.label } as const;
  const node = isSafeUrl(link.href, state.schemes)
    ? ({ type: 'link', href: link.href, title: null, children: [label] } as const)
    : label;
  if (node.type === 'link') state.activeDepth = state.brackets.length;
  return push(state, node, link.end);
}

function readEntity(state: InlineState): boolean {
  const match = entity.exec(state.text.slice(state.at, state.at + 40));
  if (!match) return false;
  state.buffer += decodeEntities(match[0]);
  state.at += match[0].length;
  return true;
}

/** Ends a line. The text before it is flushed, so the buffer only ever holds one line. */
function readNewline(state: InlineState): boolean {
  const isHard = state.lineBreaks || state.text.endsWith('  ', state.at);
  const trailing = state.at - lineContentEnd(state.text, state.at);
  state.buffer = state.buffer.slice(0, state.buffer.length - trailing);
  const next = skipSpaces(state.text, state.at + 1);
  if (isHard) return push(state, { type: 'lineBreak' }, next);
  state.buffer += '\n';
  flush(state);
  state.at = next;
  return true;
}

function openBracket(state: InlineState, isImage: boolean): true {
  flush(state);
  const start = state.at + (isImage ? 2 : 1);
  const bracket: Bracket = { kind: 'bracket', isImage, start };
  state.brackets.push({ bracket, at: state.items.length, activeDepth: state.activeDepth });
  state.items.push(bracket);
  state.at = start;
  return true;
}

const readers = new Map<string, (state: InlineState) => boolean>([
  ['\\', readBackslash],
  ['`', readBackticks],
  ['*', readDelimiter],
  ['_', readDelimiter],
  ['~', readDelimiter],
  ['!', (state) => state.text[state.at + 1] === '[' && openBracket(state, true)],
  ['[', (state) => openBracket(state, false)],
  [']', closeBracket],
  ['<', readAngle],
  ['&', readEntity],
  ['\n', readNewline],
]);

/** Parses the inline content of a paragraph, heading or table cell. */
export function parseMarkdownInlines(
  text: string,
  definitions: MarkdownDefinitions,
  options: MarkdownInlineOptions = {},
): MarkdownInline[] {
  const { tokens, linkSchemes = [], webLinks = false, lineBreaks = false } = options;
  const state: InlineState = {
    tokens,
    lineBreaks,
    schemes: linkSchemes.length === 0 ? defaultUrlSchemes : [...defaultUrlSchemes, ...linkSchemes],
    text,
    at: 0,
    items: [],
    brackets: [],
    activeDepth: 0,
    buffer: '',
    definitions,
    codeRuns: null,
  };
  while (state.at < text.length) {
    const char = requireDefined(text[state.at]);
    if (readers.get(char)?.(state)) continue;
    state.buffer += char;
    state.at += 1;
  }
  flush(state);
  const nodes = toNodes(resolveEmphasis(state.items));
  return webLinks ? linkWebAddresses(nodes) : nodes;
}
