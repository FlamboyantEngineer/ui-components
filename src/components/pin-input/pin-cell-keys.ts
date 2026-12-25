'use client';

// The keys and focus of a pin input's cells: moving between cells, erasing, completing, selecting
// the whole code, and the cell in the tab order.
import { type FocusEvent, type KeyboardEvent, useState } from 'react';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { hasCommandModifier } from '../../utils/is-free-edit-key.js';
import { readCommandKey } from '../shortcut/shortcut.js';

/** What a cell's keys need: where it is, where focus may go and how to erase. */
interface CellKeyContext {
  index: number;
  value: string;
  active: number;
  isEditable: boolean;
  focusCell(index: number): void;
  erase(index: number): void;
  /** Commits a full code and calls `onComplete` with it: Enter on a full code. */
  complete(): void;
  /** Whether every cell is selected (Ctrl or Cmd with A), and the actions on that selection. */
  whole: WholeSelection;
}

/** The whole code selected at once, as Ctrl or Cmd with A selects it. */
interface WholeSelection {
  isSelected: boolean;
  select(): void;
  /** Ends the selection without changing the code. */
  release: () => void;
  /** Empties every cell and focuses the first one. */
  clear(): void;
  /** Replaces the whole code with `text`, written from the first cell, as one edit. */
  replace(text: string, isReplacement?: boolean): void;
}

/** The whole-code selection: Ctrl or Cmd with A selects every cell until another key or a press. */
export function useWholeSelection(edits: {
  clear: () => void;
  replace: WholeSelection['replace'];
}): WholeSelection {
  const [isSelected, setSelected] = useState(false);
  return {
    isSelected,
    select: () => setSelected(true),
    release: () => setSelected(false),
    clear: () => {
      setSelected(false);
      edits.clear();
    },
    replace: (text, isReplacement) => {
      setSelected(false);
      edits.replace(text, isReplacement);
    },
  };
}

const modifierKeys = new Set(['Control', 'Meta', 'Shift', 'Alt', 'AltGraph', 'OS']);

/** Ctrl or Cmd with C, X or V: the clipboard events that follow act on the whole code. */
function isClipboardChord(event: KeyboardEvent<HTMLInputElement>) {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    ['c', 'x', 'v'].includes(readCommandKey(event.nativeEvent))
  );
}

/** A key that types one character, with no command modifier. */
function isTypedCharacter(event: KeyboardEvent<HTMLInputElement>) {
  return Array.from(event.key).length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/**
 * Ctrl or Cmd with A selects every cell. On that selection Backspace or Delete empties them all, a
 * typed character replaces the code from the first cell, and copy, cut and paste act on the whole
 * code (their events follow the chord); a modifier alone keeps the selection. Any other key ends
 * the selection and acts as usual. Tells whether the key was taken.
 */
function handleWholeSelectionKey(event: KeyboardEvent<HTMLInputElement>, cell: CellKeyContext) {
  const { whole } = cell;
  const isSelectAll =
    (event.ctrlKey || event.metaKey) && !event.altKey && readCommandKey(event.nativeEvent) === 'a';
  if (isSelectAll) {
    event.preventDefault();
    if (cell.value !== '') whole.select();
    return true;
  }
  if (!whole.isSelected) return false;
  if (modifierKeys.has(event.key) || isClipboardChord(event)) return true;
  if ((event.key === 'Backspace' || event.key === 'Delete') && cell.isEditable) {
    event.preventDefault();
    whole.clear();
    return true;
  }
  if (isTypedCharacter(event) && cell.isEditable) {
    event.preventDefault();
    whole.replace(event.key);
    return true;
  }
  whole.release();
  return false;
}

/**
 * The arrow keys, Home and End move between cells, Left and Right as the cells run, left to right
 * in every page direction; Backspace erases and moves back; Enter on a full code completes it;
 * typing the character a cell already holds moves on, as no change event follows it.
 */
export function handleCellKey(event: KeyboardEvent<HTMLInputElement>, cell: CellKeyContext) {
  // An input method composing in a text cell owns its arrows and Backspace.
  if (isComposingKey(event.nativeEvent)) return;
  if (handleWholeSelectionKey(event, cell)) return;
  const { index, value } = cell;
  // Enter keeps its default, so a form around the field still submits.
  if (event.key === 'Enter') return cell.complete();
  const moves = new Map([
    ['ArrowLeft', index - 1],
    ['ArrowRight', index + 1],
    ['Home', 0],
    ['End', cell.active],
  ]);
  const isChord = hasCommandModifier(event);
  const target = isChord ? undefined : moves.get(event.key);
  const isRetyped = event.key === value[index] && !isChord;
  if (target === undefined && event.key !== 'Backspace' && !isRetyped) return;
  event.preventDefault();
  if (target !== undefined) cell.focusCell(target);
  else if (event.key === 'Backspace' && cell.isEditable) cell.erase(index);
  else if (isRetyped) cell.focusCell(index + 1);
}

/**
 * One cell is in the tab order: the focused one, else the active one, never past the active one.
 * Focus leaving the group lets the field commit, so Tab reaches its restore button, and calls
 * `onLeave`.
 */
export function useTabbableCell(active: number, onLeave: () => void) {
  const [focused, setFocused] = useState<number | null>(null);
  return {
    tabbable: Math.min(focused ?? active, active),
    setFocused,
    onGroupBlur: (event: FocusEvent<Element>) => {
      if (event.currentTarget.contains(event.relatedTarget)) return;
      setFocused(null);
      onLeave();
    },
  };
}
