// The cell values a table with an edit history has reported and the host has not applied yet
// (specs/TABLE.md, UIC-TABLE-17.3).

import type { Key } from '../../core/props.js';
import { isSameCellValue, type TableCellValue } from './table-rows.js';

interface ReportedCell {
  /** The value the rows held at the last report or landing. */
  seen: TableCellValue;
  /** The values reported since, oldest first. */
  waiting: readonly Report[];
}

/** One reported value, an object so that two reports of one value stay apart. */
interface Report {
  value: TableCellValue;
}

/** One cell and the value the rows hold in it now. */
interface HeldCell {
  rowId: Key;
  columnId: string;
  held: TableCellValue;
}

/** The report left waiting once the rows hold `held`; null when none waits. */
function settleCell({ seen, waiting }: ReportedCell, held: TableCellValue): ReportedCell | null {
  if (isSameCellValue(held, seen)) return { seen, waiting };
  const landed = waiting.findIndex(({ value }) => isSameCellValue(value, held));
  // A value nobody reported was set elsewhere, and the last one reported is the end of the wait.
  if (landed === -1 || landed === waiting.length - 1) return null;
  return { seen: held, waiting: waiting.slice(landed + 1) };
}

/** Remembers what a table reported for each cell until the host's rows hold it. */
export function createReportedCells() {
  const rows = new Map<Key, Map<string, ReportedCell>>();
  const settle = ({ rowId, columnId, held }: HeldCell): ReportedCell | null => {
    const cells = rows.get(rowId);
    const cell = cells?.get(columnId);
    const left = cell ? settleCell(cell, held) : null;
    if (left) cells?.set(columnId, left);
    else if (cells?.delete(columnId) && cells.size === 0) rows.delete(rowId);
    return left;
  };
  const withdraw = ({ rowId, columnId }: Omit<HeldCell, 'held'>, report: Report) => {
    const cells = rows.get(rowId);
    const cell = cells?.get(columnId);
    const waiting = cell?.waiting.filter((candidate) => candidate !== report) ?? [];
    if (cell && waiting.length > 0) cells?.set(columnId, { seen: cell.seen, waiting });
    else if (cells?.delete(columnId) && cells.size === 0) rows.delete(rowId);
  };
  return {
    /** The value the cell holds or, while the host has yet to apply reports, will hold. */
    read(cell: HeldCell): TableCellValue {
      const left = settle(cell);
      return left ? left.waiting.at(-1)?.value : cell.held;
    },
    /**
     * Notes that the table reported `value` for the cell; the returned function takes the report
     * back when the host refuses it.
     */
    report(cell: HeldCell, value: TableCellValue): () => void {
      const { seen, waiting } = settle(cell) ?? { seen: cell.held, waiting: [] };
      const cells = rows.get(cell.rowId) ?? new Map<string, ReportedCell>();
      const report = { value };
      rows.set(cell.rowId, cells.set(cell.columnId, { seen, waiting: [...waiting, report] }));
      return () => withdraw(cell, report);
    },
    /** Compares every waiting cell with new rows; `readHeld` returns null for a cell that is gone. */
    settleAll(readHeld: (rowId: Key, columnId: string) => { held: TableCellValue } | null) {
      for (const [rowId, cells] of rows) {
        for (const columnId of cells.keys()) {
          const cell = readHeld(rowId, columnId);
          if (cell) settle({ rowId, columnId, held: cell.held });
          else cells.delete(columnId);
        }
        if (cells.size === 0) rows.delete(rowId);
      }
    },
  };
}

export type ReportedCells = ReturnType<typeof createReportedCells>;
