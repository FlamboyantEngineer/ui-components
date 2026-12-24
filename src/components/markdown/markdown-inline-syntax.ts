// Readers for the inline constructs of Markdown: escapes, code spans, autolinks, link targets and
// labels, and the flanking rules of emphasis delimiters (specs/MARKDOWN.md).

import { decodeEntities } from '../../utils/markup.js';
import { requireDefined } from '../../utils/require-defined.js';

export interface LinkTarget {
  href: string;
  title: string | null;
  /** Index just past the construct. */
  end: number;
}

interface DelimiterFlanking {
  canOpen: boolean;
  canClose: boolean;
}

type CharClass = 'space' | 'punctuation' | 'other';

const escapable = /^[!-/:-@[-`{-~]$/;
const escapeOrEntity = /\\([!-/:-@[-`{-~])|&(?:#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});/gi;
const uriAutolink = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/;
const emailAutolink =
  /^<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/;
const titleClosers = new Map<string, string>([
  ['"', '"'],
  ["'", "'"],
  ['(', ')'],
]);

export function isEscapable(char: string | undefined): boolean {
  return char !== undefined && escapable.test(char);
}

/** Resolves backslash escapes and entities, as in link destinations, titles and info strings. */
export function unescapeMarkdown(text: string): string {
  return text.replaceAll(escapeOrEntity, (match, escaped: string | undefined) =>
    escaped === undefined ? decodeEntities(match) : escaped,
  );
}

/** A label's lookup key: trimmed, inner whitespace collapsed, case folded. */
export function normalizeLabel(label: string): string {
  const lower = label.trim().replaceAll(/\s+/g, ' ').toLowerCase();
  // Upper case after lower case also joins the sharp S with `ss` and the two small sigmas. A
  // dotless i keeps its own key: its capital is that of the dotted one.
  return lower.replaceAll(/[^ı]+/gu, (run) => run.toUpperCase());
}

/** Index just past the run of `char` that starts at `at`. */
export function runEnd(text: string, at: number, char: string): number {
  let end = at;
  while (text[end] === char) end += 1;
  return end;
}

/** The starts of a text's backtick runs, by run length, in order. */
export type CodeRuns = ReadonlyMap<number, readonly number[]>;

/** Indexes every backtick run of `text` once, so code spans find their closing run directly. */
export function indexCodeRuns(text: string): CodeRuns {
  const runs = new Map<number, number[]>();
  for (let at = text.indexOf('`'); at !== -1;) {
    const end = runEnd(text, at, '`');
    const starts = runs.get(end - at);
    if (starts) starts.push(at);
    else runs.set(end - at, [at]);
    at = text.indexOf('`', end);
  }
  return runs;
}

/** The first of the ascending `starts` at or after `from`, by binary search. */
function firstStartFrom(starts: readonly number[], from: number): number | undefined {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((starts[middle] ?? Infinity) < from) low = middle + 1;
    else high = middle;
  }
  return starts[low];
}

/**
 * A code span opening at `at`: its content and end, or null when no equal run closes it. `runs`
 * indexes the text's backtick runs (`indexCodeRuns`), so a long line of unclosed runs stays
 * linear.
 */
export function readCodeSpan(
  text: string,
  at: number,
  runs: CodeRuns,
): { text: string; end: number } | null {
  const openEnd = runEnd(text, at, '`');
  const size = openEnd - at;
  const search = firstStartFrom(runs.get(size) ?? [], openEnd);
  if (search === undefined) return null;
  const content = text.slice(openEnd, search).replaceAll('\n', ' ');
  const isPadded = content.startsWith(' ') && content.endsWith(' ') && /[^ ]/.test(content);
  return { text: isPadded ? content.slice(1, -1) : content, end: search + size };
}

/** An autolink (`<https://…>` or `<name@example.com>`) at `at`. */
export function readAutolink(
  text: string,
  at: number,
): { href: string; label: string; end: number } | null {
  const rest = text.slice(at);
  const uri = uriAutolink.exec(rest);
  if (uri?.[1]) return { href: uri[1], label: uri[1], end: at + uri[0].length };
  const email = emailAutolink.exec(rest);
  if (email?.[1]) return { href: `mailto:${email[1]}`, label: email[1], end: at + email[0].length };
  return null;
}

function skipWhitespace(text: string, at: number): number {
  return at + (/^[ \t]*\n?[ \t]*/.exec(text.slice(at))?.[0].length ?? 0);
}

/** Index of the first unescaped `char` from `at` before any `stop` character, or -1. */
function findUnescaped(
  text: string,
  at: number,
  { char, stop }: { char: string; stop: string },
): number {
  for (let index = at; index < text.length; index += 1) {
    const current = requireDefined(text[index]);
    if (current === '\\' && isEscapable(text[index + 1])) index += 1;
    else if (current === char) return index;
    else if (stop.includes(current)) return -1;
  }
  return -1;
}

/**
 * How deeply a bare destination's parentheses may nest, as CommonMark allows: an unclosed run of
 * openers stops here instead of reading to the end of the paragraph from every bracket.
 */
const maxParenDepth = 32;

/** A bare destination: no spaces or control characters, balanced parentheses. */
function readBareDestination(text: string, at: number): number {
  let depth = 0;
  let index = at;
  for (; index < text.length; index += 1) {
    const char = requireDefined(text[index]);
    if (char === '\\' && isEscapable(text[index + 1])) index += 1;
    else if (char <= ' ' || char === '\u007f') break;
    else if (char === '(' && depth === maxParenDepth) return -1;
    else if (char === '(') depth += 1;
    else if (char === ')' && depth === 0) break;
    else if (char === ')') depth -= 1;
  }
  return depth === 0 && index > at ? index : -1;
}

function readDestination(text: string, at: number): { href: string; end: number } | null {
  if (text[at] === '<') {
    const close = findUnescaped(text, at + 1, { char: '>', stop: '<\n' });
    return close === -1 ? null : { href: text.slice(at + 1, close), end: close + 1 };
  }
  const end = readBareDestination(text, at);
  return end === -1 ? null : { href: text.slice(at, end), end };
}

function readTitle(text: string, at: number): { title: string; end: number } | null {
  const closer = titleClosers.get(text[at] ?? '');
  if (!closer) return null;
  const close = findUnescaped(text, at + 1, { char: closer, stop: closer === ')' ? '(' : '' });
  return close === -1 ? null : { title: text.slice(at + 1, close), end: close + 1 };
}

/** An inline link target `(destination "title")` opening at `at`. */
export function readLinkTarget(text: string, at: number): LinkTarget | null {
  let index = skipWhitespace(text, at + 1);
  if (text[index] === ')') return { href: '', title: null, end: index + 1 };
  const destination = readDestination(text, index);
  if (!destination) return null;
  index = skipWhitespace(text, destination.end);
  const title = index > destination.end ? readTitle(text, index) : null;
  if (title) index = skipWhitespace(text, title.end);
  if (text[index] !== ')') return null;
  return {
    href: unescapeMarkdown(destination.href),
    title: title ? unescapeMarkdown(title.title) : null,
    end: index + 1,
  };
}

/** CommonMark's longest link label, in characters (code points). */
const maxLabelLength = 999;
const fittingLabel = new RegExp(`^.{0,${maxLabelLength}}$`, 'su');

/** Whether the label `text[start, end)` is within CommonMark's limit. */
export function fitsLinkLabel(text: string, start: number, end: number): boolean {
  const units = end - start;
  if (units <= maxLabelLength) return true;
  return units <= maxLabelLength * 2 && fittingLabel.test(text.slice(start, end));
}

/** A link label `[label]` opening at `at`: its raw text and end. */
export function readLinkLabel(text: string, at: number): { label: string; end: number } | null {
  const close = findUnescaped(text, at + 1, { char: ']', stop: '[' });
  if (close === -1 || !fitsLinkLabel(text, at + 1, close)) return null;
  return { label: text.slice(at + 1, close), end: close + 1 };
}

/** The whole code point at `index`, or the one whose second half sits there; empty outside. */
export function readCharacterAt(text: string, index: number): string {
  const isTrail = /[\udc00-\udfff]/.test(text.charAt(index));
  const start = isTrail && /[\ud800-\udbff]/.test(text.charAt(index - 1)) ? index - 1 : index;
  const point = text.codePointAt(start);
  return point === undefined ? '' : String.fromCodePoint(point);
}

function classify(char: string): CharClass {
  if (char === '' || /\s/.test(char)) return 'space';
  return /[\p{P}\p{S}]/u.test(char) ? 'punctuation' : 'other';
}

/** Whether the delimiter run `text[start, end)` may open or close emphasis. */
export function readFlanking(text: string, start: number, end: number): DelimiterFlanking {
  const before = classify(readCharacterAt(text, start - 1));
  const after = classify(readCharacterAt(text, end));
  const left = after !== 'space' && (after !== 'punctuation' || before !== 'other');
  const right = before !== 'space' && (before !== 'punctuation' || after !== 'other');
  if (text[start] !== '_') return { canOpen: left, canClose: right };
  return {
    canOpen: left && (!right || before === 'punctuation'),
    canClose: right && (!left || after === 'punctuation'),
  };
}
