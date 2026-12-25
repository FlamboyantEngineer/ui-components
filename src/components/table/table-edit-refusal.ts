// What becomes of an edit the host refuses (specs/TABLE.md, UIC-TABLE-17.4).

import type { Key } from '../../core/props.js';
import { isThenable } from '../../utils/is-thenable.js';
import { isSameCellValue, type TableCellValue } from './table-rows.js';

/**
 * What a host answers to reported edits: `false`, or a promise of it, refuses the whole batch.
 * Any other answer accepts it.
 */
export type TableEditAnswer = boolean | void | Promise<unknown>;

/** One recorded cell change; the id finds it again after its values were rebased. */
export interface RecordedChange {
  id: symbol;
  rowId: Key;
  columnId: string;
  before: TableCellValue;
  after: TableCellValue;
}

export type RecordedEntry = readonly RecordedChange[];

/** The recorded entries on each side; the last of each is the next to undo or redo. */
export interface HistoryStacks {
  past: readonly RecordedEntry[];
  future: readonly RecordedEntry[];
}

/** Runs `withdraw` once the host is known to refuse: at once for `false`, later for a promise of it. */
export function whenRefused(answer: TableEditAnswer, withdraw: () => void) {
  if (answer === false) withdraw();
  else if (isThenable<unknown>(answer)) {
    // A rejection refuses nothing and is the host's to handle: this reader of it reports nothing.
    void answer.then(
      (settled) => {
        if (settled === false) withdraw();
      },
      () => undefined,
    );
  }
}

/** The change next to a refused one in the same cell, rebased past the refused value. */
function rebase(change: RecordedChange, refused: RecordedChange, isUndo: boolean): RecordedChange {
  if (isUndo && isSameCellValue(change.after, refused.before)) {
    return { ...change, after: refused.after };
  }
  if (!isUndo && isSameCellValue(change.before, refused.after)) {
    return { ...change, before: refused.before };
  }
  return change;
}

/** Takes one refused change out of `changes`, the recorded changes from oldest to newest. */
function withdrawChange(
  changes: readonly RecordedChange[],
  id: symbol,
  isUndo: boolean,
): readonly RecordedChange[] {
  const index = changes.findIndex((change) => change.id === id);
  const refused = changes[index];
  if (!refused) return changes;
  const isSameCell = (change: RecordedChange) =>
    change.rowId === refused.rowId && change.columnId === refused.columnId;
  const neighbor = isUndo
    ? changes.slice(0, index).findLast(isSameCell)
    : changes.slice(index + 1).find(isSameCell);
  return changes.flatMap((change) => {
    if (change === refused) return [];
    const rebased = change === neighbor ? rebase(change, refused, isUndo) : change;
    return isSameCellValue(rebased.before, rebased.after) ? [] : [rebased];
  });
}

/**
 * The history without the changes the host refused, as if they were never made: a later change of
 * the same cell starts from the value the cell kept, and after a refused undo an earlier one ends
 * at it. Returns `stacks` itself when none of the changes is recorded any more.
 */
export function withdrawChanges(
  stacks: HistoryStacks,
  ids: readonly symbol[],
  isUndo: boolean,
): HistoryStacks {
  const timeline = [...stacks.past, ...[...stacks.future].reverse()].flat();
  const left = ids.reduce<readonly RecordedChange[]>(
    (changes, id) => withdrawChange(changes, id, isUndo),
    timeline,
  );
  if (left === timeline) return stacks;
  const byId = new Map(left.map((change) => [change.id, change]));
  const keep = (entries: readonly RecordedEntry[]) =>
    entries.flatMap((entry) => {
      const kept = entry.flatMap((change) => byId.get(change.id) ?? []);
      return kept.length > 0 ? [kept] : [];
    });
  return { past: keep(stacks.past), future: keep(stacks.future) };
}
