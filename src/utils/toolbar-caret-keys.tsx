'use client';

import { type ComponentProps, type FocusEvent, type KeyboardEvent, useRef } from 'react';
import { getInteractionModality } from '../primitives/index.js';
import { isComposingKey } from './is-composing-key.js';
import { isElement, isHTMLElement, nodeOf } from './is-element.js';
import { hasCommandModifier } from './is-free-edit-key.js';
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

/** An arrow with Alt, Control or Meta, which belongs to the browser: Alt+Left goes back a page. */
function isArrowChord(event: ToolbarKeyEvent): boolean {
  return event.key.startsWith('Arrow') && hasCommandModifier(event);
}

/** Tab pressed in a text control inside the toolbar, which the control may use itself. */
function isFieldTab(event: ToolbarKeyEvent): boolean {
  return (
    event.key === 'Tab' && event.target !== event.currentTarget && isInTextControl(event.target)
  );
}

/**
 * Remembers the control the toolbar was left from and gives it focus again when Tab returns, in
 * place of React Aria's memory: that one also moves a pointer press to the remembered control, away
 * from the control under the pointer, and takes the toolbar's own element for a control.
 */
function useFocusMemory() {
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  return {
    /** Notes the control Tab leaves from, before React Aria visits the control at the boundary. */
    noteTab: (event: ToolbarKeyEvent) => {
      const { currentTarget: toolbar, target } = event;
      if (target !== toolbar && isHTMLElement(target) && toolbar.contains(target))
        lastFocusedRef.current = target;
    },
    onBlurCapture: (event: FocusEvent<HTMLDivElement>) => {
      const { currentTarget: toolbar, target, relatedTarget } = event;
      if (target === toolbar || !toolbar.contains(nodeOf(target))) return;
      if (!toolbar.contains(nodeOf(relatedTarget))) lastFocusedRef.current ??= target;
    },
    onFocusCapture: (event: FocusEvent<HTMLDivElement>) => {
      const { currentTarget: toolbar, target, relatedTarget: from } = event;
      const isFromControl = from !== toolbar && toolbar.contains(nodeOf(from));
      if (target === toolbar) {
        // An arrow past the first control, or a press between two, reached the toolbar itself.
        if (isFromControl && isHTMLElement(from)) from.focus({ preventScroll: true });
        return;
      }
      if (isFromControl || !toolbar.contains(nodeOf(target))) return;
      const previous = lastFocusedRef.current;
      lastFocusedRef.current = null;
      if (from === toolbar || getInteractionModality() !== 'keyboard') return;
      if (previous && toolbar.contains(previous)) previous.focus();
    },
  };
}

function CaretKeyToolbar(props: ComponentProps<'div'>) {
  const { role, tabIndex, onKeyDownCapture: move, onKeyDown } = props;
  const { noteTab, ...memory } = useFocusMemory();
  // A toolbar inside another is a group: the outer one owns its keys and its focus.
  const isToolbar = role === 'toolbar';
  const moveFocus = (event: ToolbarKeyEvent) => {
    if (event.key === 'Tab') {
      // From the toolbar itself the browser's own order leads to the nearest control.
      if (event.target === event.currentTarget) return;
      noteTab(event);
    }
    move?.(event);
  };
  return (
    <div
      {...props}
      {...(isToolbar ? memory : undefined)}
      tabIndex={isToolbar ? tabIndex : undefined}
      onKeyDownCapture={(event) => {
        if (isFieldTab(event) || isArrowChord(event)) return;
        if (isPickerSideArrow(event)) {
          moveFocus(event);
          event.preventDefault();
          event.stopPropagation();
        } else if (!isFieldArrow(event) || !keepsArrow(event)) moveFocus(event);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!isFieldTab(event) || event.defaultPrevented) return;
        if (!isComposingKey(event.nativeEvent)) moveFocus(event);
      }}
    />
  );
}

/**
 * Draws a toolbar element whose arrow keys leave a text control's caret alone: React Aria moves
 * focus on an arrow before any control sees it, so from a text control it moves only when the
 * caret is at the end of the text in the arrow's direction, with no modifier and no composition.
 * Tab from a text control leaves the row only once the control passed it on, so a completion can
 * take it, and a composing Tab stays with the input method.
 * A closed picker never sees Left or Right: the row moves on, and the picker's value stays.
 * Tab returns to the control last used, while a press goes to the control under the pointer.
 */
export function renderCaretKeyToolbar(props: ComponentProps<'div'>) {
  return <CaretKeyToolbar {...props} />;
}

/**
 * Draws the same toolbar element for one that scrolls: Firefox would make a scroller a tab stop of
 * its own, though the arrow keys and the controls already reach everything in it.
 */
export function renderCaretKeyScroller(props: ComponentProps<'div'>) {
  return <CaretKeyToolbar {...props} tabIndex={-1} />;
}
