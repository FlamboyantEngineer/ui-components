import { describe, expect, it } from 'vitest';
import { compareBlocks, type DocumentBlock } from '../../utils/compare-blocks.js';
import { requireDefined } from '../../utils/require-defined.js';
import { createRedlineWords, cutAtMarks, type RedlineWords } from './redline-text.js';

const flatten = (words: RedlineWords[]) =>
  words.map(({ change, runs }) => `${change}:${runs.map((run) => run.text).join('|')}`);

const oldBlock: DocumentBlock = {
  id: 'a',
  type: 'paragraph',
  text: 'Bake the tart hot.',
  marks: [{ type: 'bold', start: 0, end: 4 }],
};
const newBlock: DocumentBlock = {
  id: 'a',
  type: 'paragraph',
  text: 'Bake the tart warm.',
  marks: [{ type: 'italic', start: 9, end: 18 }],
};

describe('cutAtMarks', () => {
  it('UIC-REDLINE-COMPARE-2.3 applies separated marks without reading each one for every run', () => {
    let reads = 0;
    const count = 512;
    const marks = Array.from({ length: count }, (_, index) => ({
      type: 'bold' as const,
      get start() {
        reads += 1;
        return index * 2;
      },
      end: index * 2 + 1,
    }));
    const block: DocumentBlock = { type: 'paragraph', text: 'ab'.repeat(count), marks };
    const runs = cutAtMarks(block.text, { block, start: 0 });
    expect(runs).toHaveLength(count * 2);
    expect(runs.at(-2)?.marks[0]).toBe(marks.at(-1));
    expect(runs.at(-1)?.marks).toEqual([]);
    expect(reads).toBeLessThan(count * 20);
  });

  it('UIC-REDLINE-COMPARE-2.3 cuts text where marks start and end and keeps those over each cut', () => {
    const block: DocumentBlock = {
      type: 'paragraph',
      text: 'one two three',
      marks: [
        { type: 'bold', start: 0, end: 7 },
        { type: 'link', start: 4, end: 13, href: '/two' },
        { type: 'code', start: 2, end: 2 },
      ],
    };
    const runs = cutAtMarks('ne two thr', { block, start: 1 });
    expect(runs.map((run) => [run.text, run.marks.map((mark) => mark.type)])).toEqual([
      ['ne ', ['bold']],
      ['two', ['bold', 'link']],
      [' thr', ['link']],
    ]);
    expect(cutAtMarks('', { block, start: 0 })).toEqual([]);
  });

  it('UIC-REDLINE-COMPARE-2.3 keeps one link per run: the latest start, then the shortest, then the last', () => {
    const linksOf = (marks: DocumentBlock['marks']) =>
      cutAtMarks('abcdef', { block: { type: 'paragraph', text: 'abcdef', marks }, start: 0 }).map(
        (run) => [run.text, run.marks.map((mark) => mark.href ?? mark.type)],
      );
    const link = (start: number, end: number, href: string) =>
      ({ type: 'link', start, end, href }) as const;
    expect(linksOf([link(0, 4, '/a'), link(2, 6, '/b')])).toEqual([
      ['ab', ['/a']],
      ['cd', ['/b']],
      ['ef', ['/b']],
    ]);
    expect(linksOf([link(0, 6, '/a'), link(2, 4, '/b')])).toEqual([
      ['ab', ['/a']],
      ['cd', ['/b']],
      ['ef', ['/a']],
    ]);
    expect(linksOf([link(0, 6, '/a'), link(0, 6, '/b')])).toEqual([['abcdef', ['/b']]]);
    expect(linksOf([link(0, 6, '/a'), link(0, 3, '/b')])).toEqual([
      ['abc', ['/b']],
      ['def', ['/a']],
    ]);
    expect(linksOf([link(0, 3, '/a'), link(3, 6, '/b')])).toEqual([
      ['abc', ['/a']],
      ['def', ['/b']],
    ]);
    expect(
      linksOf([
        { type: 'bold', start: 0, end: 6 },
        { type: 'bold', start: 2, end: 4 },
        { type: 'italic', start: 2, end: 6 },
      ]),
    ).toEqual([
      ['ab', ['bold']],
      ['cd', ['bold', 'italic']],
      ['ef', ['bold', 'italic']],
    ]);
  });
});

describe('createRedlineWords', () => {
  const [row] = compareBlocks([oldBlock], [newBlock]).rows;

  it('UIC-REDLINE-COMPARE-2.1 draws kept, deleted and inserted words inline', () => {
    expect(flatten(createRedlineWords(requireDefined(row), 'both'))).toEqual([
      'equal:Bake the |tart ',
      'removed:hot',
      'added:warm',
      'equal:.',
    ]);
  });

  it('UIC-REDLINE-COMPARE-2.2 keeps deleted words on the old side and inserted on the new', () => {
    expect(flatten(createRedlineWords(requireDefined(row), 'old'))).toEqual([
      'equal:Bake| the tart ',
      'removed:hot',
      'equal:.',
    ]);
    expect(flatten(createRedlineWords(requireDefined(row), 'new'))).toEqual([
      'equal:Bake the |tart ',
      'added:warm',
      'equal:.',
    ]);
  });

  it('UIC-REDLINE-COMPARE-2.3 takes deleted words’ marks from the old block and the rest from the new', () => {
    const words = createRedlineWords(requireDefined(row), 'both');
    expect(requireDefined(words[0]).runs.map((run) => run.marks.map((mark) => mark.type))).toEqual([
      [],
      ['italic'],
    ]);
    expect(requireDefined(requireDefined(words[1]).runs[0]).marks).toEqual([]);
    expect(requireDefined(requireDefined(words[2]).runs[0]).marks.map((mark) => mark.type)).toEqual(
      ['italic'],
    );
  });

  it('UIC-REDLINE-COMPARE-2.1 draws added and removed blocks whole', () => {
    const { rows } = compareBlocks(
      [{ type: 'quote', text: 'Gone' }],
      [{ type: 'code', text: 'x = 1' }],
    );
    const [removed, added] = rows;
    expect(flatten(createRedlineWords(requireDefined(removed), 'both'))).toEqual(['removed:Gone']);
    expect(flatten(createRedlineWords(requireDefined(removed), 'old'))).toEqual(['removed:Gone']);
    expect(createRedlineWords(requireDefined(removed), 'new')).toEqual([]);
    expect(flatten(createRedlineWords(requireDefined(added), 'both'))).toEqual(['added:x = 1']);
    expect(createRedlineWords(requireDefined(added), 'old')).toEqual([]);
  });

  it('UIC-REDLINE-COMPARE-2.2 draws a moved block only at its own position on each side', () => {
    const { rows } = compareBlocks(
      [
        { id: 'm', type: 'paragraph', text: 'Moved text' },
        { id: 'k', type: 'paragraph', text: 'Kept' },
      ],
      [
        { id: 'k', type: 'paragraph', text: 'Kept' },
        { id: 'm', type: 'paragraph', text: 'Moved text now' },
      ],
    );
    const from = requireDefined(rows[0]);
    const to = requireDefined(rows[2]);
    expect(flatten(createRedlineWords(from, 'both'))).toEqual(['equal:Moved text']);
    expect(flatten(createRedlineWords(from, 'old'))).toEqual(['equal:Moved text']);
    expect(createRedlineWords(from, 'new')).toEqual([]);
    expect(createRedlineWords(to, 'old')).toEqual([]);
    expect(flatten(createRedlineWords(to, 'new'))).toEqual(['equal:Moved text', 'added: now']);
    expect(flatten(createRedlineWords(to, 'both'))).toEqual(['equal:Moved text', 'added: now']);
  });
});
