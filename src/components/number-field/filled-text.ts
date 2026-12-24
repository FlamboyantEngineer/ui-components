'use client';

import { type RefObject, useEffect } from 'react';
import { getComposedActiveElement } from '../../utils/focus-target.js';
import { useLatest } from '../../utils/use-latest.js';

/**
 * Calls `onFill` with text the browser filled in while the input had no focus. An autofill tells
 * the input with `input` and `change` events, but focus never leaves it, so nothing else ends the
 * typing. The `input` event tells a fill from typing: a browser also sends `change` for typed text,
 * as focus leaves the input, and that text may still be a draft, such as while the field's menu is
 * open.
 */
export function useFilledText(
  input: RefObject<HTMLInputElement | null>,
  onFill: (text: string) => void,
): void {
  const latest = useLatest(onFill);
  useEffect(() => {
    const element = input.current;
    if (!element) return undefined;
    let isFilled = false;
    const onInput = () => {
      isFilled = getComposedActiveElement(element) !== element;
    };
    const onChange = () => {
      if (isFilled) latest.current(element.value);
      isFilled = false;
    };
    element.addEventListener('input', onInput);
    element.addEventListener('change', onChange);
    return () => {
      element.removeEventListener('input', onInput);
      element.removeEventListener('change', onChange);
    };
  }, [input, latest]);
}
