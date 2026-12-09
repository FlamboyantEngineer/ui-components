'use client';

import { type RefObject, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { Key } from '../../core/props.js';
import { ComboBoxStateContext } from '../../primitives/index.js';
import { useNativeReset } from '../../utils/use-native-reset.js';
import { useMarkedAction } from './combobox-reasons.js';

/** The value React Aria's combobox state holds: a key, a list of keys, or none. */
export type ComboboxStateValue = Key | Key[] | null;

function isSameValue(left: ComboboxStateValue, right: ComboboxStateValue): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((key, index) => Object.is(key, right[index]));
  }
  return Object.is(left, right);
}

/** Whether a native reset is under way, read by the combobox to hold the changes it makes. */
type ResetProbe = RefObject<() => boolean>;

/**
 * The combobox's value change for React Aria, held while a native reset is under way, and what
 * `ComboboxReset` needs to apply the reset or undo it.
 */
export function useHeldChange(probeRef: ResetProbe, report: (value: ComboboxStateValue) => void) {
  return {
    probeRef,
    report,
    onChange: (value: ComboboxStateValue) => {
      if (!probeRef.current()) report(value);
    },
  };
}

interface ComboboxResetProps {
  input: RefObject<HTMLInputElement | null>;
  probeRef: ResetProbe;
  isControlled: boolean;
  /** Reports a value the reset put back to an uncontrolled combobox. */
  report: (value: ComboboxStateValue) => void;
}

/**
 * React Aria resets the combobox on its form's own `reset` listener, before a listener that cancels
 * the reset has run. This part, inside the combobox, notes its value and text as the reset starts;
 * a cancelled reset puts them back, and one that went through leaves the value the combobox
 * mounted with, reported once.
 */
export function ComboboxReset({ input, probeRef, isControlled, report }: ComboboxResetProps) {
  const state = useContext(ComboBoxStateContext);
  const runMarked = useMarkedAction();
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria's combo box state holds the value this field gave it
  const read = () => (state?.value ?? null) as ComboboxStateValue;
  const [initial] = useState(read);
  const snapshot = useRef<{ value: ComboboxStateValue; text: string } | null>(null);
  const isResetting = useNativeReset(
    input,
    () => {
      const before = snapshot.current;
      snapshot.current = null;
      if (!state || !before || isSameValue(before.value, initial)) return;
      runMarked({ change: 'reset' }, () => {
        if (isControlled) state.setValue(initial);
        else report(initial);
      });
    },
    {
      onStart: () => {
        snapshot.current = state ? { value: read(), text: state.inputValue } : null;
      },
      onCancel: () => {
        const before = snapshot.current;
        snapshot.current = null;
        if (!state || !before) return;
        runMarked({ change: 'reset', input: 'reset' }, () => {
          state.setValue(before.value);
          state.setInputValue(before.text);
        });
      },
    },
  );
  useLayoutEffect(() => {
    probeRef.current = isResetting;
  });
  return null;
}
