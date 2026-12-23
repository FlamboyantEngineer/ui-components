'use client';

import { type KeyboardEvent, type RefObject, useLayoutEffect, useRef } from 'react';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { getShortcutPlatform, readCommandKey } from '../shortcut/shortcut.js';
import {
  breakLine,
  type CodeEdit,
  type CodeSelection,
  deletePair,
  indentSelection,
  insertPair,
  outdentSelection,
  skipCloser,
} from './code-editing.js';

interface CodeKeysOptions {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  /** The last text the editor handed to its host, as opposed to a replacement from outside. */
  localValueRef: RefObject<string>;
  applyEdit: (edit: CodeEdit) => void;
  /** Spaces per indentation level. */
  indent: number;
  indentWithTab: boolean;
  autoCloseBrackets: boolean;
  /** `false` leaves Enter to the caller, without a line break. */
  multiline: boolean;
  /** A read-only or disabled editor makes no edits. */
  isLocked: boolean;
  /** Ctrl+F or Cmd+F, when the editor offers search. */
  onFind: (() => void) | undefined;
  /** F8 and Shift+F8 go to the next and previous problem; returns whether there is one. */
  onProblem: (delta: 1 | -1) => boolean;
}

/** The text and selection a key acts on. */
interface KeyTarget {
  key: string;
  shiftKey: boolean;
  value: string;
  selection: CodeSelection;
}

const brackets = new Set(['(', '[', '{', '"', "'", '`']);

const pairClosers = new Set([')', ']', '}', '"', "'", '`']);

/** Keys pressed on their own before a chord, which keep Escape's "Tab leaves" until the chord. */
const modifierKeys = new Set(['Shift', 'Control', 'Alt', 'Meta']);

function hasModifier(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey || event.altKey;
}

/**
 * Whether modifiers make the press a shortcut rather than typing. Many layouts type brackets and
 * quotes with Option on a Mac or AltGr (Control+Alt on Windows), so those still pair; Alt alone
 * types nothing elsewhere.
 */
function isChord(event: KeyboardEvent): boolean {
  const isPairKey = brackets.has(event.key) || pairClosers.has(event.key);
  const canType = event.altKey && !event.metaKey;
  if (isPairKey && canType && (event.ctrlKey || getShortcutPlatform() === 'mac')) return false;
  return hasModifier(event);
}

/**
 * The editing keys of a code editor: Tab and Shift+Tab indentation (left by Escape then Tab or
 * Shift+Tab), Enter keeping the indentation, bracket and quote pairs, and the shortcuts for search
 * and problems. Returns a handler that reports whether it used the key.
 */
export function useCodeKeys(options: CodeKeysOptions) {
  const { inputRef, value, localValueRef, applyEdit, indent, isLocked } = options;
  const tabLeaves = useRef(false);
  /**
   * Closers the editor inserted, as distances from the end of the text, innermost last; those the
   * caret has left behind are dropped at the next key.
   */
  const insertedClosers = useRef<number[]>([]);
  useLayoutEffect(() => {
    if (value !== localValueRef.current) insertedClosers.current = [];
  }, [value, localValueRef]);

  const editFor = ({ key, shiftKey, value, selection }: KeyTarget): CodeEdit | null => {
    if (key === 'Tab') {
      return shiftKey
        ? outdentSelection(value, selection, indent)
        : indentSelection(value, selection, indent);
    }
    if (key === 'Enter') return breakLine(value, selection, indent);
    if (!options.autoCloseBrackets) return null;
    if (key === 'Backspace') return deletePair(value, selection);
    const distance = value.length - selection.end;
    // A closer the caret has gone past is no longer one to step over: forget it.
    const closers = insertedClosers.current;
    while ((closers.at(-1) ?? -1) > distance) closers.pop();
    if (pairClosers.has(key) && insertedClosers.current.at(-1) === distance) {
      const skip = skipCloser(value, selection, key);
      if (skip) insertedClosers.current.pop();
      if (skip) return skip;
    }
    const pair = brackets.has(key) ? insertPair(value, selection, key) : null;
    if (pair && selection.start === selection.end) insertedClosers.current.push(distance + 1);
    return pair;
  };

  const handleShortcut = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const key = readCommandKey(event);
    const isCommand = (event.ctrlKey || event.metaKey) && !event.altKey;
    if (event.key === 'F8' && !hasModifier(event))
      return options.onProblem(event.shiftKey ? -1 : 1);
    if (!isCommand || key !== 'f' || !options.onFind) return false;
    options.onFind();
    return true;
  };

  return (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const input = inputRef.current;
    if (!input || isComposingKey(event.nativeEvent)) return false;
    const leaving = tabLeaves.current;
    if (!modifierKeys.has(event.key)) tabLeaves.current = event.key === 'Escape';
    if (handleShortcut(event)) {
      event.preventDefault();
      return true;
    }
    if (event.key === 'Enter' && !options.multiline) {
      event.preventDefault();
      return false;
    }
    const isTab = event.key === 'Tab';
    if (isLocked || isChord(event) || (isTab && (leaving || !options.indentWithTab))) {
      return false;
    }
    const selection = { start: input.selectionStart, end: input.selectionEnd };
    const edit = editFor({
      key: event.key,
      shiftKey: event.shiftKey,
      value: input.value,
      selection,
    });
    // Tab stays in an editor that indents with it, even with nothing to outdent.
    if (!edit && !isTab) return false;
    event.preventDefault();
    if (edit) applyEdit(edit);
    return true;
  };
}
