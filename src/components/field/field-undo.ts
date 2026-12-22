'use client';

import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { measureCommonEnds } from '../../utils/measure-common-ends.js';
import { useLatest } from '../../utils/use-latest.js';
import { readCommandKey } from '../shortcut/shortcut.js';
import { isOwnFieldTarget } from './field-root.js';

/** The undo and redo of one field, as its root element registers them. */
export interface FieldUndo {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  undo(): void;
  redo(): void;
}

type FieldUndoDirection = 'undo' | 'redo';

// Keyed by the field's root element, so an entry leaves with its element and nothing else can reach
// a field's history: there is no channel that every mounted field listens to.
const registry = new WeakMap<Element, FieldUndo>();

/** Registers the undo of the field whose root is `root`; returns the function that removes it. */
export function registerFieldUndo(root: Element, undo: FieldUndo): () => void {
  registry.set(root, undo);
  return () => {
    // A later registration on the same element stays when an earlier one's cleanup runs late.
    if (registry.get(root) === undo) registry.delete(root);
  };
}

/**
 * The undo of the field nearest to `element` (the element itself or its closest ancestor that is a
 * field root), or `null` outside any field. A host's shortcut handler passes the focused element.
 */
export function getFieldUndo(element: Element | null | undefined): FieldUndo | null {
  for (let node = element ?? null; node; node = node.parentElement) {
    const undo = registry.get(node);
    if (undo) return undo;
  }
  return null;
}

/** The direction of an undo or redo chord: Ctrl or Cmd with Z, Shift+Z or Y. */
function undoDirection(event: KeyboardEvent): FieldUndoDirection | null {
  if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return null;
  // An input method composing in the control owns its keys.
  if (isComposingKey(event.nativeEvent)) return null;
  const key = readCommandKey(event);
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  return key === 'y' && !event.shiftKey ? 'redo' : null;
}

/**
 * For the key handler of a control whose text is a draft until the reader finishes it: while the
 * text is unfinished (`isEdited`), the field's undo chord takes the draft back (`takeBack`) and
 * leaves the field's older values alone, and the redo chord does nothing. Returns whether the key
 * was such a chord.
 */
export function handleDraftUndo(
  event: KeyboardEvent,
  draft: { isEdited: boolean; takeBack: () => void },
): boolean {
  const direction = undoDirection(event);
  if (!direction || !draft.isEdited) return false;
  event.preventDefault();
  if (direction === 'undo') draft.takeBack();
  return true;
}

/** The control a chord was pressed in and the text it showed, until the step it asked for shows. */
interface SteppedText {
  control: HTMLInputElement | HTMLTextAreaElement;
  before: string;
}

/** The text control `target` is, when it holds a caret (an `email` or `checkbox` input does not). */
function readSteppedText(target: EventTarget | null): SteppedText | null {
  if (!isHTMLElement(target, 'input') && !isHTMLElement(target, 'textarea')) return null;
  return target.selectionEnd === null ? null : { control: target, before: target.value };
}

/**
 * Keeps the caret at the change an undo or redo makes, where the reader goes on editing: writing a
 * control's value puts its caret at the end of the text. Returns the function that waits for the
 * text of a control to change, or stops waiting.
 */
function useSteppedCaret(): (stepped: SteppedText | null) => void {
  const waiting = useRef<SteppedText | null>(null);
  useLayoutEffect(() => {
    if (!waiting.current) return;
    const { control, before } = waiting.current;
    const after = control.value;
    if (after === before) return;
    waiting.current = null;
    const caret = after.length - measureCommonEnds(before, after).suffix;
    control.setSelectionRange(caret, caret);
  });
  return (stepped) => {
    waiting.current = stepped;
  };
}

/**
 * Registers a field's undo on its root element (read through `getRoot` after each commit) and returns
 * the root's key handler, which applies undo and redo chords pressed inside the field.
 */
export function useFieldUndo(getRoot: () => Element | null, undo: FieldUndo) {
  // The field's state is a new object on every render: the root registers one handle for its whole
  // life, which reads the latest state, instead of registering again after each render.
  const latest = useLatest(undo);
  const [handle] = useState<FieldUndo>(() => ({
    get canUndo() {
      return latest.current.canUndo;
    },
    get canRedo() {
      return latest.current.canRedo;
    },
    undo: () => latest.current.undo(),
    redo: () => latest.current.redo(),
  }));
  useEffect(() => {
    const root = getRoot();
    return root ? registerFieldUndo(root, handle) : undefined;
  }, [getRoot, handle]);

  const keepCaret = useSteppedCaret();

  return (event: KeyboardEvent<HTMLElement>) => {
    // The next key belongs to what the control shows now.
    keepCaret(null);
    const direction = undoDirection(event);
    // Keys from a menu portalled inside the field's React tree, or from a field nested in it, are
    // not the field's own.
    if (!direction || !isOwnFieldTarget(event.currentTarget, event.target)) return;
    if (direction === 'undo' ? !undo.canUndo : !undo.canRedo) return;
    event.preventDefault();
    keepCaret(readSteppedText(event.target));
    undo[direction]();
  };
}
