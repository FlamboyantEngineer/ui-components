'use client';

import { type KeyboardEvent, useLayoutEffect, useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { useLatest } from '../../utils/use-latest.js';
import { walkTree } from '../../utils/walk-tree.js';
import { readCommandKey } from '../shortcut/shortcut.js';
import { createReportedCells, type ReportedCells } from './reported-cells.js';
import {
  type HistoryApplier,
  readHistoryChannel,
  type TableCellChange,
  type TableEditHistory,
} from './table-edit-history.js';
import { type RecordedChange, type TableEditAnswer, whenRefused } from './table-edit-refusal.js';
import {
  acceptsCellWrites,
  getCellValue,
  isSameCellValue,
  type TableColumn,
  type TableRow,
} from './table-rows.js';
import type { TableChildRows } from './table-tree.js';
import type { TableCellEdit } from './use-cell-editing.js';

interface RecordedEditsOptions<T> {
  rows: readonly T[];
  columns: readonly TableColumn<T>[];
  getChildRows?: TableChildRows<T>;
  isRowDisabled: (row: T) => boolean;
  onCellsChange?: ((edits: readonly TableCellEdit<T>[]) => TableEditAnswer) | undefined;
  editHistory?: TableEditHistory | undefined;
}

/** The table's edit callbacks, recording what they report, and the root's undo and redo keys. */
interface RecordedEdits<T> {
  onCellsChange: RecordedEditsOptions<T>['onCellsChange'];
  rootProps: object;
}

/** What Control or Command with Z or Y asks for: undo, or redo with Shift or with Y. */
function readHistoryKey(event: KeyboardEvent<HTMLElement>): 'undo' | 'redo' | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || isComposingKey(event.nativeEvent)) {
    return null;
  }
  const letter = readCommandKey(event);
  if (letter === 'z') return event.shiftKey ? 'redo' : 'undo';
  return letter === 'y' && !event.shiftKey ? 'redo' : null;
}

/** The cell an edit writes and the value its row held when the reader made it. */
function toHeldCell<T extends TableRow>(row: T, column: TableColumn<T>) {
  return { rowId: row.id, columnId: column.id, held: getCellValue(row, column) };
}

/**
 * The changes edits make: each edit's row, column and value before and after, when it changes. The
 * value before is the last one reported while the host has yet to apply it.
 */
function toChanges<T extends TableRow>(
  edits: readonly TableCellEdit<T>[],
  columns: readonly TableColumn<T>[],
  reported: ReportedCells,
): TableCellChange[] {
  return edits.flatMap((edit) => {
    const column = columns.find((candidate) => candidate.id === edit.columnId);
    if (!column) return [];
    const cell = toHeldCell(edit.row, column);
    const before = reported.read(cell);
    if (isSameCellValue(before, edit.value)) return [];
    return [{ rowId: edit.row.id, columnId: edit.columnId, before, after: edit.value }];
  });
}

/**
 * Counts the edits of an accepted batch as on their way until the rows hold them, or until the
 * host's promise refuses them.
 */
function reportEdits<T extends TableRow>(
  edits: readonly TableCellEdit<T>[],
  { columns, reported }: { columns: readonly TableColumn<T>[]; reported: ReportedCells },
  answer: TableEditAnswer,
) {
  if (answer === false) return;
  const withdrawals = edits.flatMap(({ row, columnId, value }) => {
    const column = columns.find((candidate) => candidate.id === columnId);
    return column ? [reported.report(toHeldCell(row, column), value)] : [];
  });
  whenRefused(answer, () => {
    for (const withdraw of withdrawals) withdraw();
  });
}

/**
 * Applies changes through the table's callbacks: a change applies only while its row is still
 * among the table's rows and enabled, its column allows editing and its cell still holds the value the change left there, or will
 * once the host applies what the table reported, so an entry never overwrites a change made since.
 * Returns the changes it applied and the host's answer to them.
 */
function useHistoryApplier<T extends TableRow>(
  options: RecordedEditsOptions<T>,
  { isConnected, reported }: { isConnected: boolean; reported: ReportedCells },
): HistoryApplier {
  const { rows, getChildRows } = options;
  const rowsById = useMemo(() => {
    if (!isConnected) return null;
    const index = new Map<Key, T>();
    for (const row of walkTree(rows, getChildRows)) {
      index.set(row.id, row);
    }
    return index;
  }, [isConnected, rows, getChildRows]);
  const latest = useLatest({ ...options, rowsById });
  useLayoutEffect(() => {
    if (!rowsById) return;
    reported.settleAll((rowId, columnId) => {
      const row = rowsById.get(rowId);
      const column = latest.current.columns.find((candidate) => candidate.id === columnId);
      return row && column ? { held: getCellValue(row, column) } : null;
    });
  }, [rowsById, reported, latest]);
  return (changes, direction) => {
    const { columns, isRowDisabled, onCellsChange } = latest.current;
    const isUndo = direction === 'undo';
    const applied: RecordedChange[] = [];
    const edits = changes.flatMap((change) => {
      const row = latest.current.rowsById?.get(change.rowId);
      const column = columns.find((candidate) => candidate.id === change.columnId);
      if (!row || !column || !acceptsCellWrites(column) || isRowDisabled(row)) return [];
      const expected = isUndo ? change.after : change.before;
      if (!isSameCellValue(reported.read(toHeldCell(row, column)), expected)) return [];
      applied.push(change);
      return [{ row, columnId: column.id, value: isUndo ? change.before : change.after }];
    });
    const answer = edits.length > 0 ? onCellsChange?.(edits) : undefined;
    reportEdits(edits, { columns, reported }, answer);
    return { applied, answer };
  };
}

/**
 * A table's edit history: with `editHistory`, the edits its callbacks report are recorded as one
 * entry per report, the history applies its entries through the same callbacks, and Control or
 * Command with Z undoes and with Shift+Z or Y redoes, unless the key belongs to a field, editable
 * content or an input method composition.
 */
export function useRecordedEdits<T extends TableRow>(
  options: RecordedEditsOptions<T>,
): RecordedEdits<T> {
  const { editHistory, columns, onCellsChange } = options;
  const channel = editHistory ? readHistoryChannel(editHistory) : null;
  const [reported] = useState(createReportedCells);
  const apply = useHistoryApplier(options, { isConnected: channel !== null, reported });
  const applyRef = useLatest(apply);
  const connect = channel?.connect;
  useLayoutEffect(
    () => connect?.((changes, direction) => applyRef.current(changes, direction)),
    [connect, applyRef],
  );
  if (!channel || !editHistory) return { onCellsChange, rootProps: {} };
  return {
    onCellsChange:
      onCellsChange &&
      ((edits) => {
        const answer = onCellsChange(edits);
        if (answer === false) return answer;
        const withdraw = channel.record(toChanges(edits, columns, reported));
        reportEdits(edits, { columns, reported }, answer);
        whenRefused(answer, withdraw);
        return answer;
      }),
    rootProps: {
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const action = event.defaultPrevented ? null : readHistoryKey(event);
        if (!action || isEditableTarget(event.target)) return;
        event.preventDefault();
        if (action === 'undo') editHistory.undo();
        else editHistory.redo();
      },
    },
  };
}
