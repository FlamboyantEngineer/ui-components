'use client';

// When a date-time field's change commits (specs/DATE-TIME-FIELD.md, UIC-DATE-TIME-FIELD-1.3): what
// the reader types in the segments commits once, on Enter or when focus leaves the field; a pick in
// the popover, a wheel or step button step, a preset and a quick action commit at once.

import { createContext, type KeyboardEvent, type RefObject, useContext, useRef } from 'react';
import { getComposedActiveElement } from '../../utils/composed-focus.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import type { DateFieldValue } from './date-values.js';

/** Runs a change that commits at once even though focus is on a segment: a wheel or button step. */
type RunStep = (step: () => void) => void;

/** The nearest picker's step runner; outside a picker a step just runs. */
export const DateStepContext = createContext<RunStep>((step) => step());

/** The step runner of the nearest picker, for the wheel over a segment and the time step buttons. */
export function useRunStep(): RunStep {
  return useContext(DateStepContext);
}

/** What a picker reports a change to: a value typed in its segments, or one picked. */
export interface DateEntryHandlers {
  /** Sets and commits a value picked, stepped, preset or cleared. */
  onPick: (value: DateFieldValue) => void;
  /** Sets a value typed in the segments, which commits on Enter or when focus leaves the field. */
  onType: (value: DateFieldValue) => void;
  /** Commits the value typed in the segments, when the field would take it. */
  onFinish: () => void;
}

/**
 * Routes a picker's changes: one made while focus is on the segments (`root`, their group) is typed,
 * unless a wheel or button step runs it; any other, from the popover, is a pick. Enter pressed in
 * the segments finishes the typing.
 */
export function useDateEntry(root: RefObject<HTMLElement | null>, handlers: DateEntryHandlers) {
  const isStepping = useRef(false);
  const runStep: RunStep = (step) => {
    isStepping.current = true;
    try {
      step();
    } finally {
      isStepping.current = false;
    }
  };
  const change = (value: DateFieldValue) => {
    const group = root.current;
    const active = group ? getComposedActiveElement(group) : null;
    const isTyped = !isStepping.current && active !== null && group?.contains(active) === true;
    if (isTyped) handlers.onType(value);
    else handlers.onPick(value);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || isComposingKey(event.nativeEvent)) return;
    handlers.onFinish();
  };
  return { change, runStep, onKeyDown };
}
