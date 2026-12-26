// Tab between the input and the controls the list draws beside its options (UIC-COMBOBOX-5.9).
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';
import { getComposedActiveElement } from '../../utils/composed-focus.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { listTabbables } from '../../utils/tabbable.js';

/** The input, and the shown headers that Tab has not gone through yet; each joins as it mounts. */
export interface ComboboxHeaderRefs {
  inputRef: RefObject<HTMLInputElement | null>;
  headersRef: RefObject<Set<HTMLElement>>;
}

function isPlainTab(event: KeyboardEvent): boolean {
  const { key, altKey, ctrlKey, metaKey } = event;
  return key === 'Tab' && !altKey && !ctrlKey && !metaKey && !isComposingKey(event);
}

/** Focuses the first control of the first header left, in document order. */
function focusNextHeader(headers: ReadonlySet<HTMLElement>): boolean {
  const ordered = [...headers].sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );
  const control = ordered.flatMap((header) => listTabbables(header))[0];
  control?.focus();
  return control !== undefined;
}

/** Tab in the input: moves into a header left to visit and says so, else leaves the key alone. */
export function tabIntoHeader(
  event: ReactKeyboardEvent,
  headersRef: ComboboxHeaderRefs['headersRef'],
): boolean {
  if (!isPlainTab(event.nativeEvent) || event.shiftKey) return false;
  if (!focusNextHeader(headersRef.current)) return false;
  // Before React Aria picks the highlighted option, as focus stays in the combobox.
  event.preventDefault();
  event.stopPropagation();
  return true;
}

/** Whether Tab stops once for both, as the arrow keys go between them. */
function isSameStop(from: Element, to: Element): boolean {
  const group = from.closest('[role="toolbar"], [role="radiogroup"]');
  if (group?.contains(to)) return true;
  if (!isHTMLElement(from, 'input') || !isHTMLElement(to, 'input')) return false;
  return from.type === 'radio' && to.type === 'radio' && from.name === to.name;
}

/** Whether Tab, or Shift+Tab, on the control focused in `header` leaves the header. */
function isLeavingHeader(header: HTMLElement, isBackward: boolean): boolean {
  const controls = listTabbables(header);
  const active = getComposedActiveElement(header);
  if (!isHTMLElement(active)) return false;
  const index = controls.indexOf(active);
  if (index === -1) return false;
  const ahead = isBackward ? controls.slice(0, index) : controls.slice(index + 1);
  return ahead.every((control) => isSameStop(active, control));
}

/**
 * Adds a shown header to those Tab goes to, and hands Tab past its last control, or Shift+Tab past
 * its first, to the input. Returns the clean-up.
 */
export function watchHeader(header: HTMLElement, { headersRef, inputRef }: ComboboxHeaderRefs) {
  const headers = headersRef.current;
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isPlainTab(event) || !isLeavingHeader(header, event.shiftKey)) return;
    event.preventDefault();
    event.stopPropagation();
    // Going on, the reader is done with this header: the next Tab in the input leaves the field.
    if (!event.shiftKey) headers.delete(header);
    if (event.shiftKey || !focusNextHeader(headers)) inputRef.current?.focus();
  };
  // Ahead of the popover's focus scope, which listens on the document and would focus what follows
  // the input, leaving the field.
  const view = getOwnerWindow(header);
  headers.add(header);
  view.addEventListener('keydown', onKeyDown, true);
  return () => {
    headers.delete(header);
    view.removeEventListener('keydown', onKeyDown, true);
  };
}
