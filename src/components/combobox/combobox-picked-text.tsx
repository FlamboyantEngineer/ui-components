'use client';

import { useContext, useLayoutEffect, useRef } from 'react';
import { ComboBoxStateContext } from '../../primitives/index.js';
import { useMarkedAction } from './combobox-reasons.js';

interface ComboboxPickedTextProps {
  /** The combobox's props: its selection mode, and whether the caller controls the text. */
  owner: { selectionMode?: 'single' | 'multiple' | undefined; inputValue?: string | undefined };
}

/**
 * React Aria writes the chosen option's label back to the input as the list closes, but looks it
 * up in the collection of the open list, which a later search may have left it out of: it writes
 * nothing, and the value stays. This part, inside the combobox, has React Aria write the label again
 * once the list has closed, when its collection names the option once more (the caller's known
 * options or the options the combobox picked itself). Only while React Aria owns the input's text,
 * and for a single choice: a multiple combobox's input never holds a chosen label.
 */
export function ComboboxPickedText({ owner }: ComboboxPickedTextProps) {
  const isSingle = owner.selectionMode !== 'multiple';
  const isTextControlled = owner.inputValue !== undefined;
  const state = useContext(ComboBoxStateContext);
  const wasOpenRef = useRef(false);
  // React Aria may name the chosen key only a render after the list closed.
  const isClosingRef = useRef(false);
  useLayoutEffect(() => {
    if (!state) return;
    if (wasOpenRef.current && !state.isOpen) isClosingRef.current = true;
    wasOpenRef.current = state.isOpen;
    if (state.isOpen) isClosingRef.current = false;
    if (!isClosingRef.current || isTextControlled || !isSingle) return;
    if (state.selectedKey === null) return;
    isClosingRef.current = false;
    // An empty input with a chosen option is a label React Aria could not find; `revert` looks it up
    // again in the collection it builds from the current items, and the list stays closed.
    if (state.inputValue === '') state.revert();
  });
  return null;
}

/**
 * Keeps a custom-value field's typed text in the input. React Aria writes the chosen option's label,
 * or nothing, whenever the chosen key changes, which a typed value or a restored one also does;
 * this part writes the field's text back, as text the combobox wrote (`sync`).
 */
export function ComboboxEntryText({ text }: { text: string | undefined }) {
  const state = useContext(ComboBoxStateContext);
  const runMarked = useMarkedAction();
  useLayoutEffect(() => {
    if (!state || text === undefined || state.inputValue === text) return;
    runMarked({ input: 'sync' }, () => state.setInputValue(text));
  });
  return null;
}
