'use client';

import { type RefObject, useEffect, useState } from 'react';
import { useWheelSteps } from '../../utils/use-wheel-steps.js';
import { addStep, type NumberSteps } from './number-field-parts.js';
import { snapNumberValue } from './snap-number-value.js';

/**
 * Whether a step is so small that JavaScript writes it with an exponent (`1e-7`). React Aria counts
 * the decimals of a number from the text after its dot, so it rounds such a step to nothing.
 */
export function isFineStep(step: number): boolean {
  return step > 0 && step < 1e-6;
}

/**
 * The value one step up (`direction` 1) or down (-1), or `null` at the end of the range, as React
 * Aria steps: a value off the step grid moves to the next grid value that way.
 */
export function findFineStep(
  value: number | null,
  direction: 1 | -1,
  steps: NumberSteps,
): number | null {
  const { minValue, maxValue, step } = steps;
  const bounds = { minValue, maxValue, step };
  if (value === null) return snapNumberValue(addStep(null, direction, steps), bounds);
  const snapped = snapNumberValue(value, bounds);
  if ((snapped - value) * direction > 0) return snapped;
  const next = snapNumberValue(addStep(value, direction * step, steps), bounds);
  return (next - value) * direction > 0 ? next : null;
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
