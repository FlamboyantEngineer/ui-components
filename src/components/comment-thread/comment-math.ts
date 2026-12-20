// Finds math in a comment's text before Markdown reads it (UIC-COMMENT-THREAD-3.7): `$…$` inline
// and `$$…$$` display. The rules keep prices and other dollar signs text: an inline span opens on a
// `$` followed by a non-space and closes on a `$` after a non-space that no digit follows. A `$`
// after an odd run of backslashes is escaped. Math holds no backtick and no blank line, so code
// spans and paragraphs keep their bounds.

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

/** The end of `$$…$$` opened at `at`, after its closing `$$`, or -1. */
function readDisplay(text: string, at: number): number {
  for (
    let close = text.indexOf('$$', at + 2);
    close !== -1;
    close = text.indexOf('$$', close + 1)
  ) {
    if (isEscaped(text, close)) continue;
    return isMathSource(text.slice(at + 2, close)) ? close + 2 : -1;
  }
  return -1;
}

/** The end of `$…$` opened at `at`, after its closing `$`, or -1. */
function readInline(text: string, at: number): number {
  if (isWhitespace(text[at + 1]) || text[at + 1] === '$') return -1;
  for (let close = text.indexOf('$', at + 1); close !== -1; close = text.indexOf('$', close + 1)) {
    const source = text.slice(at + 1, close);
    if (source.includes('`') || blankLine.test(source)) return -1;
    if (isEscaped(text, close) || isWhitespace(text[close - 1])) continue;
    if (/\d/.test(text[close + 1] ?? '')) continue;
    return close + 1;
  }
  return -1;
}

/** Splits a comment's text into text and math, in order. Text with no math is one text part. */
export function splitCommentMath(text: string): CommentMathPart[] {
  const parts: CommentMathPart[] = [];
  let start = 0;
  let at = text.indexOf('$');
  while (at !== -1) {
    if (isEscaped(text, at)) {
      at = text.indexOf('$', at + 1);
      continue;
    }
    const display = text.startsWith('$$', at);
    const end = display ? readDisplay(text, at) : readInline(text, at);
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
