// Finds math in a comment's text before Markdown reads it (UIC-COMMENT-THREAD-3.7): `$…$` inline
// and `$$…$$` display. The rules keep prices and other dollar signs text: an inline span opens on a
// `$` followed by a non-space and closes on a `$` after a non-space that no digit follows. A `$`
// after an odd run of backslashes is escaped. Math holds no backtick and no blank line, and inline
// math ends with its block, so code spans and blocks keep their bounds.

import { findBlockEnds } from './comment-math-blocks.js';

/** A piece of a comment's text: plain text, or math with its source as written. */
export type CommentMathPart =
  { kind: 'text'; text: string } | { kind: 'math'; source: string; display: boolean; raw: string };

const blankLine = /\n[ \t]*\n/;

function isEscaped(text: string, at: number): boolean {
  let count = 0;
  for (let index = at - 1; index >= 0 && text[index] === '\\'; index -= 1) count += 1;
  return count % 2 === 1;
}

function isWhitespace(char: string | undefined): boolean {
  return char === undefined || /\s/.test(char);
}

/** Math may not hold a backtick or a blank line, and is not blank. */
function isMathSource(source: string): boolean {
  return source.trim() !== '' && !source.includes('`') && !blankLine.test(source);
}

/** The place of the next thing sought at or after `from`, or infinity. */
type Finder = (from: number) => number;

/**
 * A finder that keeps its last answer, for questions that only move forward: the text between two
 * answers is searched once however many dollars ask, so a list of prices costs linear time.
 */
function createFinder(find: Finder): Finder {
  let found = -1;
  return (from) => {
    if (found < from) {
      const next = find(from);
      found = next === -1 ? Infinity : next;
    }
    return found;
  };
}

/** The next `$` that may close inline math: unescaped, after a non-space, before no digit. */
function findInlineClose(text: string, from: number): number {
  let close = text.indexOf('$', from);
  while (close !== -1) {
    const isClose =
      !isWhitespace(text[close - 1]) &&
      !/\d/.test(text[close + 1] ?? '') &&
      !isEscaped(text, close);
    if (isClose) return close;
    close = text.indexOf('$', close + 1);
  }
  return -1;
}

/** The end of `$$…$$` opened at `at`, after its closing `$$`, or -1. */
function readDisplay(text: string, at: number): number {
  let close = text.indexOf('$$', at + 2);
  while (close !== -1 && isEscaped(text, close)) close = text.indexOf('$$', close + 1);
  return close !== -1 && isMathSource(text.slice(at + 2, close)) ? close + 2 : -1;
}

/** A finder of the places inline math cannot run across; the text's lines are read once asked. */
function createBlockEndFinder(text: string): Finder {
  let ends: number[] | null = null;
  let next = 0;
  return createFinder((from) => {
    ends ??= findBlockEnds(text);
    while ((ends[next] ?? Infinity) < from) next += 1;
    return ends[next] ?? -1;
  });
}

/** Finds what matches a pattern from a place on. */
function createPatternFinder(text: string, pattern: RegExp): Finder {
  const global = new RegExp(pattern, 'gu');
  return createFinder((from) => {
    global.lastIndex = from;
    return global.exec(text)?.index ?? -1;
  });
}

/** What follows a currency sign (`US$, `, `**US$**`) and starts no math. */
const afterCurrencySign = /[,.;:!?)]+(?:\s|$)|\*\*/y;

function isCurrencySign(text: string, at: number): boolean {
  afterCurrencySign.lastIndex = at + 1;
  return afterCurrencySign.test(text);
}

/** Reads the end of `$…$` opened at a place, after its closing `$`, or -1; places only grow. */
function createInlineReader(text: string): (at: number) => number {
  const nextClose = createFinder((from) => findInlineClose(text, from));
  const nextBacktick = createFinder((from) => text.indexOf('`', from));
  const nextBlankLine = createPatternFinder(text, blankLine);
  const nextBlockEnd = createBlockEndFinder(text);
  const nextWord = createPatternFinder(text, /\s\p{L}{2}/u);
  const nextBackslash = createFinder((from) => text.indexOf('\\', from));
  /** A price with words after it (`5 or CA`): a digit first, a word, and no LaTeX command. */
  const isPrice = (from: number, close: number) =>
    /\d/.test(text[from] ?? '') && nextWord(from) < close && nextBackslash(from) > close;
  return (at) => {
    const from = at + 1;
    if (isWhitespace(text[from]) || text[from] === '$' || isCurrencySign(text, at)) return -1;
    const close = nextClose(from);
    const bound = Math.min(nextBacktick(from), nextBlankLine(from));
    if (close >= bound || isPrice(from, close) || nextBlockEnd(from) < close) return -1;
    return close + 1;
  };
}

/** Splits a comment's text into text and math, in order. Text with no math is one text part. */
export function splitCommentMath(text: string): CommentMathPart[] {
  const parts: CommentMathPart[] = [];
  const readInline = createInlineReader(text);
  let start = 0;
  let at = text.indexOf('$');
  while (at !== -1) {
    if (isEscaped(text, at)) {
      at = text.indexOf('$', at + 1);
      continue;
    }
    const display = text.startsWith('$$', at);
    const end = display ? readDisplay(text, at) : readInline(at);
    if (end === -1) {
      at = text.indexOf('$', at + (display ? 2 : 1));
      continue;
    }
    if (at > start) parts.push({ kind: 'text', text: text.slice(start, at) });
    const raw = text.slice(at, end);
    const source = display ? raw.slice(2, -2).trim() : raw.slice(1, -1);
    parts.push({ kind: 'math', source, display, raw });
    start = end;
    at = text.indexOf('$', end);
  }
  if (start < text.length || parts.length === 0)
    parts.push({ kind: 'text', text: text.slice(start) });
  return parts;
}
