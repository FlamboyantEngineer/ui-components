import { isFieldValueEqual } from './field-value.js';

/** The values a field has shown, oldest first, and the one it shows now. */
export interface FieldHistory<T> {
  readonly entries: readonly T[];
  readonly index: number;
}

/** How many values a field remembers for undo. */
const historyLimit = 100;

/**
 * How many characters of text values a field remembers for undo, all entries together: a long text
 * recorded per character would otherwise keep up to `historyLimit` copies of itself.
 */
export const historyTextLimit = 2_000_000;

/** What a value weighs against `historyTextLimit`: a text its length, any other value nothing. */
function textSize<T>(value: T): number {
  return typeof value === 'string' ? value.length : 0;
}

/** Drops the oldest entries until the texts fit `historyTextLimit`; the newest entry always stays. */
function fitTextLimit<T>(entries: readonly T[]): readonly T[] {
  let total = entries.reduce((sum, entry) => sum + textSize(entry), 0);
  let start = 0;
  while (total > historyTextLimit && start < entries.length - 1) {
    total -= textSize(entries[start]);
    start += 1;
  }
  return start === 0 ? entries : entries.slice(start);
}

export function createFieldHistory<T>(value: T): FieldHistory<T> {
  return { entries: [value], index: 0 };
}

/** Adds `value` after the current entry, dropping redo entries; an unchanged value adds nothing. */
export function recordFieldHistory<T>(
  history: FieldHistory<T>,
  value: T,
  isEqual: (left: T, right: T) => boolean = isFieldValueEqual,
): FieldHistory<T> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the index stays inside the entries, and each entry is a value the field showed
  if (isEqual(history.entries[history.index] as T, value)) return history;
  const entries = fitTextLimit(
    [...history.entries.slice(0, history.index + 1), value].slice(-historyLimit),
  );
  return { entries, index: entries.length - 1 };
}

/** Moves one entry back (`-1`) or forward (`1`); at either end the history is unchanged. */
export function stepFieldHistory<T>(history: FieldHistory<T>, step: -1 | 1): FieldHistory<T> {
  const index = history.index + step;
  if (index < 0 || index >= history.entries.length) return history;
  return { entries: history.entries, index };
}

export function canStepFieldHistory(history: FieldHistory<unknown>, step: -1 | 1): boolean {
  return stepFieldHistory(history, step) !== history;
}
