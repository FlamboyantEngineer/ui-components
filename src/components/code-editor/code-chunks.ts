// Groups the source's lines into chunks that stay put across edits, so the highlighted copy can draw
// the chunks near the viewport line by line and every other chunk as one plain text run, and an
// edit or a scroll changes only the chunks it touches.

import type { CodeLine } from './code-lines.js';

/** Lines a new source is cut into per chunk. */
const chunkSize = 64;
/** A chunk that grows past this many lines is cut again. */
export const largestChunk = chunkSize * 2;

/** A run of whole lines. */
export interface CodeChunk {
  /** The key of the chunk's first line when it was made; stays while that line stays. */
  key: number;
  /** The index of its first line in the source. */
  start: number;
  /** The same list while the chunk holds the same line records. */
  lines: readonly CodeLine[];
}

function sameLines(a: readonly CodeLine[], b: readonly CodeLine[]): boolean {
  return a.length === b.length && a.every((line, index) => line === b[index]);
}

/**
 * The lines cut into chunks. A chunk starts again at each line that started a chunk before, so
 * edits change only the chunks around them; a chunk that grows too long is cut. A chunk whose
 * first line is removed joins the one before it.
 */
export function chunkCodeLines(
  previous: readonly CodeChunk[],
  lines: readonly CodeLine[],
): CodeChunk[] {
  const starts = new Set(previous.map((chunk) => chunk.lines[0]?.key));
  const byKey = new Map(previous.map((chunk) => [chunk.key, chunk]));
  const limit = previous.length === 0 ? chunkSize : largestChunk;
  const chunks: CodeChunk[] = [];
  let run: CodeLine[] = [];
  const close = (start: number) => {
    const first = run[0];
    if (!first) return;
    const old = byKey.get(first.key);
    const kept = old && sameLines(old.lines, run) ? old.lines : run;
    chunks.push(
      old?.start === start && kept === old.lines ? old : { key: first.key, start, lines: kept },
    );
    run = [];
  };
  lines.forEach((line, index) => {
    if (run.length >= limit || (run.length > 0 && starts.has(line.key))) close(index - run.length);
    run.push(line);
  });
  close(lines.length - run.length);
  return chunks;
}

/** The index of the chunk that holds line `line`. */
export function chunkOfLine(chunks: readonly CodeChunk[], line: number): number {
  let low = 0;
  let high = chunks.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((chunks[middle]?.start ?? 0) <= line) low = middle;
    else high = middle - 1;
  }
  return low;
}
