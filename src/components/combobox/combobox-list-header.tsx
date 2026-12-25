'use client';

import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
} from 'react';
import type { HookProps } from '../../core/hooks.js';
import { ComboBoxStateContext, useIsHidden } from '../../primitives/index.js';
import { stopConsumedEscape } from '../../utils/consumed-escape.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isElement, isHTMLElement } from '../../utils/is-element.js';
import { type ComboboxHeaderRefs, watchHeader } from './combobox-header-tab.js';

interface ComboboxListHeaderProps extends ComboboxHeaderRefs {
  /** The hook attributes of the header slot. */
  slot: HookProps;
  children: ReactNode;
}

// Controls that take typed or arrow-key input keep the focus a click gives them.
const entryControls =
  'textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="searchbox"], [role="slider"], [role="spinbutton"], [role="listbox"], input';

const pressInputTypes = new Set(['button', 'checkbox', 'image', 'radio', 'reset', 'submit']);

function isEntryControl(target: EventTarget): boolean {
  const control = isElement(target) ? target.closest(entryControls) : null;
  return isHTMLElement(control, 'input') ? !pressInputTypes.has(control.type) : control !== null;
}

/**
 * The controls above the listbox. Focus moved into it keeps the list open; a press on a button,
 * checkbox or other pressable control gives focus back to the input, so the keyboard stays on the
 * list, while a text field, select or slider keeps the focus a click gives it. Tab from the last
 * control and Escape return focus to the input, Escape as the list closes.
 */
export function ComboboxListHeader({
  slot,
  inputRef,
  headersRef,
  children,
}: ComboboxListHeaderProps) {
  const state = useContext(ComboBoxStateContext);
  // The combobox collects its options from a hidden copy of the popover. The header renders only in
  // the shown one, so its controls (a field's menu, say) never join the option collection.
  const isHidden = useIsHidden();
  const headerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const header = headerRef.current;
    return header ? watchHeader(header, { headersRef, inputRef }) : undefined;
  }, [headersRef, inputRef]);
  if (isHidden) return null;
  return (
    <div
      {...slot}
      ref={headerRef}
      // Pressable controls stop the click from bubbling, so it is caught on the way down.
      onClickCapture={(event: MouseEvent) => {
        if (!isEntryControl(event.target)) inputRef.current?.focus();
      }}
      onKeyDown={(event: KeyboardEvent) => {
        // The list is non-modal, so only the input closes it on Escape by itself. A composing
        // Escape cancels the input method's candidate in a header field instead.
        if (event.key !== 'Escape' || isComposingKey(event.nativeEvent)) return;
        // A header control that handled the Escape itself keeps the list open.
        if (stopConsumedEscape(event)) return;
        event.preventDefault();
        event.stopPropagation();
        inputRef.current?.focus();
        state?.close();
      }}
    >
      {children}
    </div>
  );
}
