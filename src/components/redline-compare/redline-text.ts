// The text a redline row draws on one side, as runs of kept, added and removed words with marks.

import type { ComparedBlockRow, DocumentBlock, DocumentMark } from '../../utils/compare-blocks.js';
import type { WordDiffHunk } from '../../utils/diff.js';
import { requireDefined } from '../../utils/require-defined.js';

/** Which text a cell draws: the old block, the new block, or both inline. */
export type RedlineSide = 'old' | 'new' | 'both';

/** How a run of words fares: kept, added or removed. */
type RedlineWordChange = 'equal' | 'added' | 'removed';

/** A piece of text under the same marks. */
export interface MarkedRun {
  text: string;
  marks: readonly DocumentMark[];
}

/** A run of words that the side keeps, adds or removes, cut where its marks change. */
export interface RedlineWords {
  change: RedlineWordChange;
  runs: MarkedRun[];
}

/** Where a hunk's text sits in a block: the block and the offset it starts at. */
interface Placed {
  change: RedlineWordChange;
  text: string;
  block: DocumentBlock;
  start: number;
}

const hunkChanges = { equal: 'equal', insert: 'added', delete: 'removed' } as const;

/**
 * Which of two marks of a kind covering the same run a run keeps: the one that starts later, then
 * the one that ends sooner, then the one listed later, so a run is inside the most specific link.
 */
function isPreferred(mark: DocumentMark, over: DocumentMark): boolean {
  if (mark.start !== over.start) return mark.start > over.start;
  return mark.end <= over.end;
}

/**
 * Cuts a block's text from `start` where a mark starts or ends, keeping the marks over each cut, one
 * of each kind.
 */
export function cutAtMarks(
  text: string,
  { block, start }: { block: DocumentBlock; start: number },
): MarkedRun[] {
  if (text.length === 0) return [];
  const end = start + text.length;
  const marks = (block.marks ?? []).filter(
    (mark) => mark.end > mark.start && mark.end > start && mark.start < end,
  );
  if (marks.length === 0) return [{ text, marks: [] }];
  const cuts = new Set([start, end]);
  for (const mark of marks) {
    if (mark.start > start && mark.start < end) cuts.add(mark.start);
    if (mark.end > start && mark.end < end) cuts.add(mark.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const positions = new Map(points.map((point, index) => [point, index]));
  const runs = points.slice(1).map((to, index) => {
    const from = requireDefined(points[index]);
    return { text: text.slice(from - start, to - start), marks: [] as DocumentMark[] };
  });
  // Visit only the runs each mark covers. Source order breaks ties between equal marks.
  for (const mark of marks) {
    const first = requireDefined(positions.get(Math.max(start, mark.start)));
    const limit = requireDefined(positions.get(Math.min(end, mark.end)));
    for (let index = first; index < limit; index += 1) {
      const kept = requireDefined(runs[index]).marks;
      const sameType = kept.findIndex((previous) => previous.type === mark.type);
      if (sameType < 0) kept.push(mark);
      else if (isPreferred(mark, requireDefined(kept[sameType]))) kept[sameType] = mark;
    }
  }
  return runs;
}

/** The word hunks of a row placed in the old and new blocks, keeping those the side draws. */
function placeHunks(row: ComparedBlockRow, words: readonly WordDiffHunk[], side: RedlineSide) {
  const placed: Placed[] = [];
  let oldOffset = 0;
  let newOffset = 0;
  for (const { kind, text } of words) {
    const isDrawn =
      !(side === 'old' && kind === 'insert') && !(side === 'new' && kind === 'delete');
    const isOld = kind === 'delete' || (kind === 'equal' && side === 'old');
    if (isDrawn) {
      const block = isOld ? requireDefined(row.oldBlock) : requireDefined(row.newBlock);
      placed.push({ change: hunkChanges[kind], text, block, start: isOld ? oldOffset : newOffset });
    }
    if (kind !== 'insert') oldOffset += text.length;
    if (kind !== 'delete') newOffset += text.length;
  }
  return placed;
}

/** The whole text of the block a side shows, kept, added or removed as the row's change says. */
function placeWhole(row: ComparedBlockRow, side: RedlineSide): Placed[] {
  const block =
    side === 'old' ? row.oldBlock : (row.newBlock ?? (side === 'both' ? row.oldBlock : undefined));
  if (!block) return [];
  const change = row.change === 'added' ? 'added' : row.change === 'removed' ? 'removed' : 'equal';
  return [{ change, text: block.text, block, start: 0 }];
}

/**
 * The words a row draws on one side: the old side keeps and removes words, the new side keeps and
 * adds them, and the inline side shows all three. A row without a word diff draws its block whole,
 * added or removed with the row; a moved block draws nothing on the side of its other position.
 */
export function createRedlineWords(row: ComparedBlockRow, side: RedlineSide): RedlineWords[] {
  if ((side === 'old' && row.move === 'to') || (side === 'new' && row.move === 'from')) return [];
  const placed = row.words ? placeHunks(row, row.words, side) : placeWhole(row, side);
  return placed.map(({ change, text, block, start }) => ({
    change,
    runs: cutAtMarks(text, { block, start }),
  }));
}
