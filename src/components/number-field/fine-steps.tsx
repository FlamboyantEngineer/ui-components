'use client';

import { type RefObject, useEffect, useState } from 'react';
import { useWheelSteps } from '../../utils/use-wheel-steps.js';

/**
 * Whether a step is so small that JavaScript writes it with an exponent (`1e-7`). React Aria counts
 * the decimals of a number from the text after its dot, so it rounds such a step to nothing.
 */
export function isFineStep(step: number): boolean {
  return step > 0 && step < 1e-6;
}

/** Steps by a fine step with the wheel over the focused input, as React Aria does by any other. */
export function FineStepWheel({
  input,
  onStep,
}: {
  input: RefObject<HTMLInputElement | null>;
  onStep: (direction: 1 | -1) => void;
}) {
  const [isFocused, setFocused] = useState(false);
  useEffect(() => {
    const element = input.current;
    if (!element) return undefined;
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    element.addEventListener('focus', onFocus);
    element.addEventListener('blur', onBlur);
    return () => {
      element.removeEventListener('focus', onFocus);
      element.removeEventListener('blur', onBlur);
    };
  }, [input]);
  useWheelSteps(input, onStep, !isFocused);
  return null;
}
