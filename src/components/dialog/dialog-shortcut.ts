import type { KeyboardEvent } from 'react';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isHTMLElement } from '../../utils/is-element.js';

interface ShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat?: boolean | undefined;
  isComposing?: boolean | undefined;
  keyCode?: number | undefined;
  defaultPrevented?: boolean | undefined;
}

// Key presses already seen by a modal; a modal opened inside another claims its own.
const claimedKeyEvents = new WeakSet<Event>();

/** Whether the key press comes from a multiline editor, where Control+Enter belongs to the editor. */
function isFromMultilineEditor(event: Event): boolean {
  return event.composedPath().some((target) => {
    if (!isHTMLElement(target)) return false;
    // A date segment is editable text but holds one number and no line breaks.
    if (target.getAttribute('role') === 'spinbutton') return false;
    if (target.tagName === 'TEXTAREA' || target.isContentEditable) return true;
    const editable = target.getAttribute('contenteditable');
    return (
      (editable !== null && editable !== 'false') ||
      target.getAttribute('aria-multiline') === 'true'
    );
  });
}

/**
 * Whether a key press is the modal's primary-action shortcut: Enter with exactly one of Control or
 * Command, no other modifier, not repeated, not composing text and not already handled.
 */
export function isDialogPrimaryShortcut(event: ShortcutEvent): boolean {
  return (
    event.key === 'Enter' &&
    event.ctrlKey !== event.metaKey &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat &&
    !isComposingKey({ isComposing: event.isComposing ?? false, keyCode: event.keyCode ?? 0 }) &&
    !event.defaultPrevented
  );
}

/** The types of a one-line text field whose Enter submits a form; a search field is left out. */
const submittingInputTypes = new Set(['text', 'number', 'email', 'password', 'url', 'tel']);

/**
 * Whether plain Enter pressed in a one-line text field of `dialog` submits it, as a browser submits
 * a form (UIC-DIALOG-6.4): not in a field of a form inside the dialog, which Enter submits
 * instead, not in a dialog opened inside it, and not while a list the field opened shows.
 */
export function isEnterSubmit(event: KeyboardEvent<HTMLElement>, dialog: Element): boolean {
  const { nativeEvent: native, target } = event;
  if (native.key !== 'Enter' || native.ctrlKey || native.metaKey || native.altKey) return false;
  if (native.shiftKey || native.repeat || native.defaultPrevented) return false;
  if (isComposingKey({ isComposing: native.isComposing, keyCode: native.keyCode })) return false;
  if (!isHTMLElement(target, 'input') || !submittingInputTypes.has(target.type)) return false;
  if (target.getAttribute('aria-expanded') === 'true' || target.form !== null) return false;
  return target.closest('[role="dialog"], [role="alertdialog"]') === dialog;
}

/**
 * Claims a key press for the innermost modal that hears it, and tells whether it is the primary-
 * action shortcut pressed outside a multiline editor. A press another modal claimed is not.
 */
export function claimPrimaryShortcut(event: KeyboardEvent<HTMLElement>): boolean {
  const native = event.nativeEvent;
  if (claimedKeyEvents.has(native)) return false;
  claimedKeyEvents.add(native);
  return isDialogPrimaryShortcut(native) && !isFromMultilineEditor(native);
}
