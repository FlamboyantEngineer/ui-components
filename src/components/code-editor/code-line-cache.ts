// What an editor drew last: the source, its tokens line by line and the lines' records, so each
// update keeps what stayed. A tokenizer that reads one token at a time is run again only around
// the edit; any other runs over the whole source, as before.

import { chunkCodeLines, type CodeChunk } from './code-chunks.js';
import { findScanStep } from './code-languages.js';
import type { CodeToken, CodeTokenizer } from './code-layers.js';
import {
  type CodeLine,
  type CodeLineDecorations,
  type CodeLineKeys,
  decorateCodeLines,
  splitTokenLines,
  updateCodeLines,
} from './code-lines.js';
import { type CodeScan, lastAtOrBefore, rescan, scanAll, tokensBetween } from './code-scan.js';
import type { CodeDecorations } from './code-segments.js';
import { findLineStarts } from './find-line-starts.js';

interface Tokenized {
  source: string;
  tokenizer: CodeTokenizer | undefined;
  /** The steps, for a tokenizer that reads one token at a time. */
  scan: CodeScan | null;
  starts: number[];
  lineTokens: ReadonlyArray<readonly CodeToken[]>;
  /**
   * After an edit, the lines tokenized again, from `first` to `last` in the new source, and how
   * many lines the edit added; every other line is the same as before, by place.
   */
  edit?: { first: number; last: number; added: number } | undefined;
}

/** The tokens of each line, cut from the steps. */
function linesOfScan(
  { scan, source, starts }: { scan: CodeScan; source: string; starts: readonly number[] },
  range = { first: 0, last: starts.length - 1 },
) {
  const lines: CodeToken[][] = [];
  for (let line = range.first; line <= range.last; line++) {
    const from = starts[line] ?? 0;
    const to = line + 1 < starts.length ? (starts[line + 1] ?? 0) - 1 : source.length;
    lines.push(tokensBetween(scan, from, to));
  }
  return lines;
}

/** Tokenizes a whole source. */
function tokenizeAll(source: string, tokenizer: CodeTokenizer | undefined): Tokenized {
  const starts = findLineStarts(source);
  const step = findScanStep(tokenizer);
  if (step) {
    const scan = scanAll(step, source);
    return { source, tokenizer, scan, starts, lineTokens: linesOfScan({ scan, source, starts }) };
  }
  const tokens = tokenizer ? tokenizer(source) : [{ text: source }];
  return { source, tokenizer, scan: null, starts, lineTokens: splitTokenLines(tokens) };
}

/** Tokenizes the source again after an edit: only the lines whose steps were read again. */
function tokenizeEdit(previous: Tokenized, source: string): Tokenized {
  const step = findScanStep(previous.tokenizer);
  if (!step || !previous.scan) return tokenizeAll(source, previous.tokenizer);
  const { scan } = previous;
  const { from, to } = rescan(step, { scan, source: previous.source }, source);
  const starts = findLineStarts(source);
  const first = lastAtOrBefore(starts, from);
  // Read to the end, the steps met no old ones: an empty last line after a break is new too.
  const last =
    to >= source.length ? starts.length - 1 : lastAtOrBefore(starts, Math.max(from, to - 1));
  const added = starts.length - previous.starts.length;
  const lineTokens = previous.lineTokens
    .slice(0, first)
    .concat(
      linesOfScan({ scan, source, starts }, { first, last }),
      previous.lineTokens.slice(last + 1 - added),
    );
  const edit = { first, last, added };
  return { source, tokenizer: previous.tokenizer, scan, starts, lineTokens, edit };
}

function sameScan(a: CodeScan, b: CodeScan): boolean {
  return (
    a.tokens.length === b.tokens.length &&
    a.tokens.every((token, index) => {
      const other = b.tokens[index];
      return other?.text === token.text && other.type === token.type;
    })
  );
}

/** The lines and decorations an editor drew last, updated in place for each render. */
export function createCodeLineCache() {
  const keys: CodeLineKeys = { next: 0 };
  let tokenized: Tokenized | null = null;
  let lines: CodeLine[] = [];
  let decorations = new Map<number, CodeLineDecorations>();
  let chunks: CodeChunk[] = [];
  const draw = (next: Tokenized) => {
    tokenized = next;
    const { edit, source, starts } = next;
    if (!edit) {
      lines = updateCodeLines(lines, { texts: source.split('\n'), tokens: next.lineTokens }, keys);
      return lines;
    }
    // Only the lines tokenized again can change; the others keep their records by place.
    const { first, last, added } = edit;
    const end = starts[last + 1];
    const texts = source.slice(starts[first], end === undefined ? undefined : end - 1).split('\n');
    const edited = updateCodeLines(
      lines.slice(first, last + 1 - added),
      { texts, tokens: next.lineTokens.slice(first, last + 1) },
      keys,
    );
    lines = lines.slice(0, first).concat(edited, lines.slice(last + 1 - added));
    return lines;
  };
  return {
    /** The lines of `source`, tokenized again only around the edit when the tokenizer allows. */
    update(source: string, tokenizer: CodeTokenizer | undefined): readonly CodeLine[] {
      if (tokenized?.source === source && tokenized.tokenizer === tokenizer) return lines;
      const isEdit = tokenized !== null && tokenized.tokenizer === tokenizer;
      return draw(
        isEdit && tokenized ? tokenizeEdit(tokenized, source) : tokenizeAll(source, tokenizer),
      );
    },
    /** The lines cut into chunks that keep their bounds across edits. */
    chunk(drawn: readonly CodeLine[]): readonly CodeChunk[] {
      chunks = chunkCodeLines(chunks, drawn);
      return chunks;
    },
    decorate(
      drawn: readonly CodeLine[],
      marks: CodeDecorations,
    ): ReadonlyMap<number, CodeLineDecorations> {
      decorations = decorateCodeLines(drawn, marks, decorations);
      return decorations;
    },
    /**
     * Tokenizes the whole source again and keeps the result when it differs from the edits' one,
     * which happens only where a rule reads text far past its token, such as a quote whose
     * partner was typed many lines below. Returns whether the lines changed.
     */
    verify(): boolean {
      const current = tokenized;
      if (!current?.scan) return false;
      const whole = tokenizeAll(current.source, current.tokenizer);
      if (!whole.scan || sameScan(whole.scan, current.scan)) return false;
      draw(whole);
      return true;
    },
  };
}
