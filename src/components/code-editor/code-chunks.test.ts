import { describe, expect, it } from 'vitest';
import { chunkCodeLines, chunkOfLine } from './code-chunks.js';
import { type CodeLine, updateCodeLines } from './code-lines.js';

const keys = { next: 0 };

function linesOf(texts: readonly string[], previous: readonly CodeLine[] = []) {
  return updateCodeLines(previous, { texts, tokens: texts.map((text) => [{ text }]) }, keys);
}

function numbered(count: number) {
  return Array.from({ length: count }, (_, index) => `line ${index}`);
}

const sizes = (chunks: ReturnType<typeof chunkCodeLines>) =>
  chunks.map(({ lines }) => lines.length);

describe('code chunks', () => {
  it('UIC-CODE-EDITOR-1.10 cuts a new source into chunks of 64 lines that start where their lines start', () => {
    const lines = linesOf(numbered(150));
    const chunks = chunkCodeLines([], lines);
    expect(sizes(chunks)).toEqual([64, 64, 22]);
    expect(chunks.map(({ start }) => start)).toEqual([0, 64, 128]);
    expect(chunks.map(({ key }) => key)).toEqual([lines[0]?.key, lines[64]?.key, lines[128]?.key]);
    expect(chunkOfLine(chunks, 0)).toBe(0);
    expect(chunkOfLine(chunks, 63)).toBe(0);
    expect(chunkOfLine(chunks, 64)).toBe(1);
    expect(chunkOfLine(chunks, 149)).toBe(2);
  });

  it('UIC-CODE-EDITOR-1.10 keeps every chunk an edit does not touch, and the bounds of the one it does', () => {
    const texts = numbered(150);
    const lines = linesOf(texts);
    const chunks = chunkCodeLines([], lines);
    const added = [...texts.slice(0, 70), 'new', ...texts.slice(70)];
    const next = chunkCodeLines(chunks, linesOf(added, lines));
    expect(sizes(next)).toEqual([64, 65, 22]);
    expect(next[0]).toBe(chunks[0]);
    expect(next[1]?.key).toBe(chunks[1]?.key);
    expect(next[1]).not.toBe(chunks[1]);
    // The last chunk holds the same lines one line further down.
    expect(next[2]?.lines).toBe(chunks[2]?.lines);
    expect(next[2]?.start).toBe(129);
  });

  it('UIC-CODE-EDITOR-1.10 cuts a chunk that grows past 128 lines and joins one whose first line goes', () => {
    const texts = numbered(100);
    const lines = linesOf(texts);
    const chunks = chunkCodeLines([], lines);
    const grown = [
      ...texts.slice(0, 10),
      ...numbered(80).map((text) => `added ${text}`),
      ...texts.slice(10),
    ];
    const next = chunkCodeLines(chunks, linesOf(grown, lines));
    expect(sizes(next)).toEqual([128, 16, 36]);
    const joined = chunkCodeLines(
      chunks,
      linesOf([...texts.slice(0, 64), ...texts.slice(65)], lines),
    );
    expect(sizes(joined)).toEqual([99]);
    expect(joined[0]?.key).toBe(chunks[0]?.key);
  });
});
