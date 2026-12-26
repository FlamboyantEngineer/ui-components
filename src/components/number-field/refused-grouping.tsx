'use client';

import {
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import type { FieldIssue, FieldState } from '../field/field.js';
import { errorIssue } from '../field/field-issue.js';
import { hasMalformedGrouping } from './number-grouping.js';

/** Text the field refused and the value it kept, so a value set from elsewhere retires the text. */
interface Refusal {
  text: string;
  value: number | null;
}

/** The value the input shows, and where its refusal is reported. */
export type RefusalOwner = Pick<FieldState<number | null>, 'value' | 'setDraftIssue'>;

/** How the input writes its number. */
interface NumberFormat {
  locale: string;
  formatOptions?: Intl.NumberFormatOptions | undefined;
}

/** The part of React Aria's number field state that writes the input's text. */
interface InputTextState {
  inputValue: string;
  setInputValue(text: string): void;
}

/**
 * Refuses typed text whose grouping no locale writes (`1.5` in German, where the dot groups
 * thousands; `hasMalformedGrouping`) instead of letting React Aria read it as another number:
 * when typing ends (Enter, Tab, blur) the value stays, the text stays in the input and the field
 * reports the provider string `numberUnreadable` until the text is edited or the value is replaced
 * from elsewhere. `guard` wraps React Aria's change handler, `inputProps` go on the group around the
 * input (its capture handlers run before the input's own) and
 * `refusedText` to `RefusedText`.
 */
export function useRefusedGrouping(
  input: RefObject<HTMLInputElement | null>,
  { value, setDraftIssue }: RefusalOwner,
  { locale, formatOptions }: NumberFormat,
) {
  const strings = useText(fieldStrings);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const current = refusal && Object.is(refusal.value, value) ? refusal : null;
  // Text read as typing ends, before React Aria parses it.
  const ending = useRef<string | null>(null);
  const issue: FieldIssue | null = current
    ? errorIssue(strings.numberUnreadable, 'badInput')
    : null;
  useLayoutEffect(() => setDraftIssue(issue));
  /** Refuses the text, when it must be, as its typing ends; whether it did. */
  const read = (text: string): boolean => {
    if (!hasMalformedGrouping(text, locale, formatOptions)) return false;
    ending.current = text;
    // React Aria reads the text later in the same event, after the browser has run the microtasks
    // of the capture listeners: later events (a step) are its own again.
    setTimeout(() => {
      ending.current = null;
    });
    setRefusal({ text, value });
    return true;
  };
  const readInput = (target: EventTarget) => {
    if (target === input.current) read(input.current.value);
  };
  /** Forgets the refusal, as the reader edits the text or takes it back. */
  const clear = () => setRefusal(null);
  const inputProps = {
    onBlurCapture: (event: FocusEvent) => readInput(event.target),
    onKeyDownCapture: (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === 'Tab') readInput(event.target);
    },
    onInput: clear,
  };
  /** React Aria's change, unless the text it read is the refused one. */
  const guard =
    (commit: (value: number) => void) =>
    (value: number): void => {
      if (ending.current !== input.current?.value) commit(value);
    };
  return { guard, clear, read, inputProps, refusedText: current?.text };
}

/**
 * Puts the refused text (`useRefusedGrouping`) back into React Aria's number field after it
 * writes the kept value over it.
 */
export function RefusedText({
  inputState,
  text,
}: {
  inputState: InputTextState;
  text: string | undefined;
}) {
  useLayoutEffect(() => {
    if (text !== undefined && inputState.inputValue !== text) inputState.setInputValue(text);
  });
  return null;
}
