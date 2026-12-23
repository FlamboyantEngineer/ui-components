'use client';

import { type RefObject, useEffect } from 'react';
import { getComposedActiveElement } from '../../utils/focus-target.js';
import { useLatest } from '../../utils/use-latest.js';

/**
 * Calls `onFill` with text the browser filled in while the input had no focus. An autofill tells
 * the input with `input` and `change` events, but focus never leaves it, so nothing else ends the
 * typing. In a focused input `change` only announces the Enter or blur that reads the text anyway.
 */
export function useFilledText(
  input: RefObject<HTMLInputElement | null>,
  onFill: (text: string) => void,
): void {
  const latest = useLatest(onFill);
  useEffect(() => {
    const element = input.current;
    if (!element) return undefined;
    const onChange = () => {
      if (getComposedActiveElement(element) !== element) latest.current(element.value);
    };
    element.addEventListener('change', onChange);
    return () => element.removeEventListener('change', onChange);
  }, [input, latest]);
}

/** `useFilledText` inside React Aria's number field, whose state is known only to its children. */
export function FilledText({
  input,
  onFill,
}: {
  input: RefObject<HTMLInputElement | null>;
  onFill: (text: string) => void;
}) {
  useFilledText(input, onFill);
  return null;
}
