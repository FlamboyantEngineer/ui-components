'use client';

import type { ComponentProps, KeyboardEvent } from 'react';
import { isComposingKey } from './is-composing-key.js';
import { isElement, isHTMLElement } from './is-element.js';
import { isInTextControl } from './text-control-keys.js';

type ToolbarKeyEvent = KeyboardEvent<HTMLDivElement>;

/** An arrow key pressed in a text control inside the toolbar, not on the toolbar itself. */
function isFieldArrow(event: ToolbarKeyEvent): boolean {
  return (
    event.key.startsWith('Arrow') &&
    event.target !== event.currentTarget &&
    isInTextControl(event.target)
  );
}

/**
 * Whether the arrow moves the field's caret towards the start of its text. Up is always backward;
 * Left is backward in left-to-right text and forward in right-to-left text, as the caret moves.
 */
function isBackward(field: Element, key: string): boolean {
  if (key === 'ArrowUp') return true;
  if (key === 'ArrowDown') return false;
  const isRtl = window.getComputedStyle(field).direction === 'rtl';
  return (key === 'ArrowLeft') !== isRtl;
}

/** Closed pickers that would step their value on Left and Right: selects and listbox buttons. */
const pickers = [
  'select',
  'button[aria-haspopup="listbox"]',
  '[role="button"][aria-haspopup="listbox"]',
].join(', ');

/**
 * Left or Right, unmodified, on a picker in the toolbar. A closed picker steps its value on them,
 * so in a toolbar the row takes them instead: along a horizontal row they move focus, and across a
 * vertical one they do nothing. The value changes only from the open list.
 */
function isPickerSideArrow(event: ToolbarKeyEvent): boolean {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return false;
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false;
  const { target } = event;
  return target !== event.currentTarget && isElement(target) && target.closest(pickers) !== null;
}

/** Whether a text field's caret sits at the end of its text the arrow points to. */
function isAtEdge(field: HTMLInputElement | HTMLTextAreaElement, key: string): boolean {
  const { selectionStart, selectionEnd, value } = field;
  if (selectionStart === null) return false;
  const edge = isBackward(field, key) ? 0 : value.length;
  return selectionStart === edge && selectionEnd === edge;
}

/**
 * Whether the field is one of several in a group inside the toolbar, such as the cells of a PIN,
 * with another of them in the arrow's direction: the group moves between its fields itself.
 */
function hasFieldBeyond(field: Element, key: string, toolbar: Element): boolean {
  const group = field.parentElement?.closest('[role="group"]');
  if (!group || group === toolbar || !toolbar.contains(group)) return false;
  const fields = [...group.querySelectorAll('input, textarea')];
  const at = fields.indexOf(field);
  return isBackward(field, key) ? at > 0 : at < fields.length - 1;
}

/**
 * Whether a field's arrow key stays with it: while an input method composes, with a modifier
 * (selection and word moves), in a control without a caret to read (editable content, sliders,
 * selects), when the caret has text to cross in the arrow's direction, or when the field's group
 * has another field that way.
 */
function keepsArrow(event: ToolbarKeyEvent): boolean {
  if (isComposingKey(event.nativeEvent)) return true;
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return true;
  const field = event.target;
  if (!isHTMLElement(field, 'input') && !isHTMLElement(field, 'textarea')) return true;
  return !isAtEdge(field, event.key) || hasFieldBeyond(field, event.key, event.currentTarget);
}

/** Tab pressed in a text control inside the toolbar, which the control may use itself. */
function isFieldTab(event: ToolbarKeyEvent): boolean {
  return (
    event.key === 'Tab' && event.target !== event.currentTarget && isInTextControl(event.target)
  );
}

/**
 * Draws a toolbar element whose arrow keys leave a text control's caret alone: React Aria moves
 * focus on an arrow before any control sees it, so from a text control it moves only when the
 * caret is at the end of the text in the arrow's direction, with no modifier and no composition.
 * Tab from a text control leaves the row only once the control passed it on, so a completion can
 * take it, and a composing Tab stays with the input method.
 * A closed picker never sees Left or Right: the row moves on, and the picker's value stays.
 */
export function renderCaretKeyToolbar(props: ComponentProps<'div'>) {
  const { onKeyDownCapture: move, onKeyDown } = props;
  return (
    <div
      {...props}
      onKeyDownCapture={(event) => {
        if (isFieldTab(event)) return;
        if (isPickerSideArrow(event)) {
          move?.(event);
          event.preventDefault();
          event.stopPropagation();
        } else if (!isFieldArrow(event) || !keepsArrow(event)) move?.(event);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!isFieldTab(event) || event.defaultPrevented) return;
        if (!isComposingKey(event.nativeEvent)) move?.(event);
      }}
    />
  );
}
