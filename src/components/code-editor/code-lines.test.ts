import { describe, expect, it } from 'vitest';
import {
  type CodeLine,
  createLineCodeMask,
  decorateCodeLines,
  noLineDecorations,
  splitTokenLines,
  updateCodeLines,
} from './code-lines.js';

function linesOf(source: string, previous: readonly CodeLine[] = [], keys = { next: 0 }) {
  const texts = source.split('\n');
  return updateCodeLines(previous, { texts, tokens: texts.map((text) => [{ text }]) }, keys);
}

const at = (start: number) => ({ start, end: start + 1, isUnmatched: false });

describe('code lines', () => {
  it('UIC-CODE-EDITOR-6.5 reads the tokens of a long line once for all its brackets', () => {
    const count = 2000;
    const tokens = Array.from({ length: count }, (_, index) => [
      { text: '[' },
      { text: `"${index}]"`, type: 'string' },
      { text: ']' },
    ]).flat();
    let reads = 0;
    const counted = tokens.map((token) => ({
      ...token,
      get text() {
        reads += 1;
        return token.text;
      },
    }));
    const text = tokens.map((token) => token.text).join('');
    const isCode = createLineCodeMask([
      { key: 0, text: 'x', tokens: [{ text: 'x' }] },
      { key: 1, text, tokens: counted },
    ]);
    const code = Array.from(text.matchAll(/\]/g), ({ index }) => index + 2).filter((at) =>
      isCode(at),
    );
    expect(code).toHaveLength(count);
    expect(reads).toBeLessThanOrEqual(tokens.length);
    expect(isCode(0)).toBe(true);
    expect(isCode(1)).toBe(true);
    expect(isCode(text.length + 2)).toBe(true);
  });

  it('UIC-CODE-EDITOR-1.2 cuts tokens at line breaks and keeps their kinds', () => {
    expect(
      splitTokenLines([
        { text: '/* a\nb */', type: 'comment' },
        { text: '\n\nc' },
        { text: '\n', type: 'space' },
      ]),
    ).toEqual([
      [{ text: '/* a', type: 'comment' }],
      [{ text: 'b */', type: 'comment' }],
      [],
      [{ text: 'c' }],
      [],
    ]);
  });

  it('UIC-CODE-EDITOR-1.2 keeps the records of the lines around an edit', () => {
    const keys = { next: 0 };
    const before = linesOf('a\nb\nc\nd', [], keys);
    const after = linesOf('a\nb\nnew\nc\nd', before, keys);
    expect(after.map(({ key }) => key)).toEqual([0, 1, 4, 2, 3]);
    expect(after[0]).toBe(before[0]);
    expect(after[3]).toBe(before[2]);
    const typed = linesOf('a\nbx\nnew\nc\nd', after, keys);
    expect(typed.map(({ key }) => key)).toEqual([0, 1, 4, 2, 3]);
    expect(typed[1]).not.toBe(after[1]);
    expect(typed[2]).toBe(after[2]);
    const removed = linesOf('a\nd', typed, keys);
    expect(removed.map(({ key }) => key)).toEqual([0, 3]);
  });

  it('UIC-CODE-EDITOR-1.2 keeps a line key and its tokens when only another line changes kind', () => {
    const keys = { next: 0 };
    const texts = ['x', 'y'];
    const before = updateCodeLines([], { texts, tokens: [[{ text: 'x' }], [{ text: 'y' }]] }, keys);
    const after = updateCodeLines(
      before,
      { texts, tokens: [[{ text: 'x', type: 'name' }], [{ text: 'y' }]] },
      keys,
    );
    expect(after[0]).toMatchObject({ key: before[0]?.key, tokens: [{ text: 'x', type: 'name' }] });
    expect(after[1]).toBe(before[1]);
  });

  it('UIC-CODE-EDITOR-3.4 UIC-CODE-EDITOR-6.5 gives each line its own decorations from its start', () => {
    const lines = linesOf('ab\ncd\nef');
    const decorations = decorateCodeLines(
      lines,
      {
        marks: [{ start: 1, end: 7, severity: 'error' }],
        matches: [{ start: 3, end: 5, isCurrent: true }],
        brackets: [{ start: 7, end: 8, isUnmatched: true }],
        caret: 5,
      },
      new Map(),
    );
    expect(decorations.get(0)).toEqual({
      ...noLineDecorations,
      marks: [{ start: 1, end: 2, severity: 'error' }],
    });
    expect(decorations.get(1)).toEqual({
      marks: [{ start: 0, end: 2, severity: 'error' }],
      matches: [{ start: 0, end: 2, isCurrent: true }],
      brackets: [],
      caret: 2,
    });
    expect(decorations.get(2)).toEqual({
      ...noLineDecorations,
      marks: [{ start: 0, end: 1, severity: 'error' }],
      brackets: [{ start: 1, end: 2, isUnmatched: true }],
    });
  });

  it('UIC-CODE-EDITOR-3.4 reads each range once per line it touches, however many lines have one', () => {
    const lines = linesOf(Array.from({ length: 1000 }, () => 'eeeeeeee').join('\n'));
    let reads = 0;
    const matches = lines.flatMap((_, line) =>
      Array.from({ length: 8 }, (_, column) => ({
        get start() {
          reads += 1;
          return line * 9 + column;
        },
        end: line * 9 + column + 1,
        isCurrent: false,
      })),
    );
    const decorations = decorateCodeLines(
      lines,
      { marks: [], matches, brackets: [], caret: null },
      new Map(),
    );
    expect(decorations.size).toBe(1000);
    expect(decorations.get(999)?.matches).toHaveLength(8);
    expect(decorations.get(999)?.matches[7]).toEqual({ start: 7, end: 8, isCurrent: false });
    expect(reads).toBeLessThanOrEqual(matches.length * 8);
  });

  it('UIC-CODE-EDITOR-3.4 touches a line whose break alone is marked without a part on it', () => {
    const decorations = decorateCodeLines(
      linesOf('ab\ncd'),
      { marks: [{ start: 2, end: 3, severity: 'error' }], matches: [], brackets: [], caret: null },
      new Map(),
    );
    expect([...decorations]).toEqual([[0, noLineDecorations]]);
  });

  it('UIC-CODE-EDITOR-6.5 keeps the decorations of the lines whose marks stay', () => {
    const lines = linesOf('(a)\n[b]');
    const empty = { marks: [], matches: [], caret: null };
    const first = decorateCodeLines(
      lines,
      { ...empty, brackets: [at(0), at(2), at(4)] },
      new Map(),
    );
    const second = decorateCodeLines(lines, { ...empty, brackets: [at(0), at(2), at(6)] }, first);
    expect(second.get(0)).toBe(first.get(0));
    expect(second.get(1)).not.toBe(first.get(1));
    expect(decorateCodeLines(lines, { ...empty, brackets: [] }, second).size).toBe(0);
  });
});
