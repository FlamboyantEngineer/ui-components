// What an editor drew last: the source, its tokens line by line and the lines' records, so each
// update keeps what stayed. A tokenizer that reads one token at a time is run again only around
// the edit, and at first only as far as the lines asked for; any other runs over the whole
// source, as before.

import { chunkCodeLines, type CodeChunk } from './code-chunks.js';
import { findScanStep, readsLocally } from './code-languages.js';
import type { CodeToken, CodeTokenizer } from './code-layers.js';
import {
  type CodeLine,
  type CodeLineDecorations,
  type CodeLineKeys,
  decorateCodeLines,
  splitTokenLines,
  updateCodeLines,
} from './code-lines.js';
import {
  type CodeScan,
  lastAtOrBefore,
  rescan,
  scanAll,
  scanTo,
  tokensBetween,
} from './code-scan.js';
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

/** The tokens of each line, cut from the steps; a line past where they end is one plain run. */
function linesOfScan(
  { scan, source, starts }: { scan: CodeScan; source: string; starts: readonly number[] },
  range = { first: 0, last: starts.length - 1 },
) {
  const lines: CodeToken[][] = [];
  for (let line = range.first; line <= range.last; line++) {
    const from = starts[line] ?? 0;
    const to = line + 1 < starts.length ? (starts[line + 1] ?? 0) - 1 : source.length;
    if (to <= scan.end) lines.push(tokensBetween(scan, from, to));
    else lines.push(from < to ? [{ text: source.slice(from, to) }] : []);
  }
  return lines;
}

/** The offset where the line after `line` starts: how far a scan must read to cover `line`. */
function endOfLine(starts: readonly number[], line: number, source: string) {
  return starts[line + 1] ?? source.length;
}

/** Tokenizes a source: a step tokenizer only as far as line `upTo`, any other all of it. */
function tokenizeAll(
  source: string,
  { tokenizer, upTo = Infinity }: { tokenizer: CodeTokenizer | undefined; upTo?: number },
): Tokenized {
  const starts = findLineStarts(source);
  const step = findScanStep(tokenizer);
  if (step) {
    const scan = scanAll(step, source, endOfLine(starts, upTo, source));
    return { source, tokenizer, scan, starts, lineTokens: linesOfScan({ scan, source, starts }) };
  }
  const tokens = tokenizer ? tokenizer(source) : [{ text: source }];
  return { source, tokenizer, scan: null, starts, lineTokens: splitTokenLines(tokens) };
}

/** The lines from `first` to `last`, of `next`, with their tokens cut from its steps again. */
function redrawLines(
  previous: Tokenized,
  next: Omit<Tokenized, 'lineTokens' | 'edit'> & { scan: CodeScan },
  { first, last }: { first: number; last: number },
): Tokenized {
  const added = next.starts.length - previous.starts.length;
  const lineTokens = previous.lineTokens
    .slice(0, first)
    .concat(linesOfScan(next, { first, last }), previous.lineTokens.slice(last + 1 - added));
  return { ...next, lineTokens, edit: { first, last, added } };
}

/**
 * The line starts of `next`, from those of `previous` and the edit between them: the starts up
 * to the edit stay, those after it move by the length it added, and only the edited text is
 * searched for line breaks.
 */
function editLineStarts(
  starts: readonly number[],
  { previous, next }: { previous: string; next: string },
  edit: { start: number; end: number },
): number[] {
  const oldEnd = previous.length - edit.end;
  const newEnd = next.length - edit.end;
  const delta = next.length - previous.length;
  const kept = lastAtOrBefore(starts, edit.start) + 1;
  const updated = starts.slice(0, kept);
  for (let at = next.indexOf('\n', edit.start); at !== -1 && at < newEnd;) {
    updated.push(at + 1);
    at = next.indexOf('\n', at + 1);
  }
  for (let index = kept; index < starts.length; index++) {
    const start = starts[index] ?? 0;
    if (start > oldEnd) updated.push(start + delta);
  }
  return updated;
}

/** Tokenizes the source again after an edit: only the lines whose steps were read again. */
function tokenizeEdit(previous: Tokenized, source: string): Tokenized {
  const step = findScanStep(previous.tokenizer);
  const { scan, tokenizer } = previous;
  if (!step || !scan) return tokenizeAll(source, { tokenizer });
  const read = rescan(step, { scan, source: previous.source }, source);
  const starts = read
    ? editLineStarts(previous.starts, { previous: previous.source, next: source }, read.edit)
    : findLineStarts(source);
  // Past where the steps end: those lines are plain runs, cut again from the new source.
  if (!read) return tokenizeAll(source, { tokenizer, upTo: lastAtOrBefore(starts, scan.end) });
  const first = lastAtOrBefore(starts, read.from);
  // Read to the end, the steps met no old ones: an empty last line after a break is new too.
  // Else up to the line that holds where the reading stopped, which may be where the steps end.
  const last = read.to >= source.length ? starts.length - 1 : lastAtOrBefore(starts, read.to);
  return redrawLines(previous, { source, tokenizer, scan, starts }, { first, last });
}

/** Reads the steps on to cover line `upTo`, and cuts the lines they reach. */
function tokenizeFurther(previous: Tokenized, upTo: number): Tokenized | null {
  const step = findScanStep(previous.tokenizer);
  const { scan, source, starts } = previous;
  if (!step || !scan || scan.end >= source.length) return null;
  const limit = endOfLine(starts, upTo, source);
  if (limit <= scan.end) return null;
  const first = lastAtOrBefore(starts, scan.end);
  scanTo(step, scan, { source, limit });
  const last = scan.end >= source.length ? starts.length - 1 : lastAtOrBefore(starts, scan.end);
  return redrawLines(previous, { ...previous, scan }, { first, last });
}

function sameScan(a: CodeScan, b: CodeScan): boolean {
  return (
    a.end === b.end &&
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
  /** The whole-source scan a check reads in slices, and the source it reads. */
  let checking: { source: string; scan: CodeScan } | null = null;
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
  /**
   * Reads the whole source again, `slice` characters at a time, to check the tokens read around
   * the edits: a custom syntax rule can read far past its token, such as a quote whose partner
   * was typed many lines below. Presets and JSON never need it, so they have nothing to check.
   * Returns `'pending'` while the reading goes on (a new source starts it again), then whether
   * the lines changed, drawing the whole source's tokens when they differ.
   */
  const check = (slice: number): boolean | 'pending' => {
    const current = tokenized;
    const step = findScanStep(current?.tokenizer);
    if (!current?.scan || !step || readsLocally(current.tokenizer)) return false;
    if (checking?.source !== current.source) {
      checking = { source: current.source, scan: { starts: [], tokens: [], end: 0 } };
    }
    const { scan, source } = checking;
    scanTo(step, scan, { source, limit: scan.end + slice });
    if (scan.end < source.length) return 'pending';
    checking = null;
    if (sameScan(scan, current.scan)) return false;
    const { starts } = current;
    draw({ ...current, scan, lineTokens: linesOfScan({ scan, source, starts }), edit: undefined });
    return true;
  };
  return {
    /**
     * The lines of `source`, tokenized again only around the edit when the tokenizer allows, and
     * read at least as far as line `upTo`.
     */
    update(
      source: string,
      tokenizer: CodeTokenizer | undefined,
      upTo = Infinity,
    ): readonly CodeLine[] {
      if (tokenized?.source === source && tokenized.tokenizer === tokenizer) {
        const further = tokenizeFurther(tokenized, upTo);
        return further ? draw(further) : lines;
      }
      const isEdit = tokenized !== null && tokenized.tokenizer === tokenizer;
      return draw(
        isEdit && tokenized
          ? tokenizeEdit(tokenized, source)
          : tokenizeAll(source, { tokenizer, upTo }),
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
    check,
    /** Checks the whole source at once (`check` in one slice); returns whether the lines changed. */
    verify: (): boolean => check(Infinity) === true,
  };
}
