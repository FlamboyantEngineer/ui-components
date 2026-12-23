import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { addStep, type NumberSteps, type StepperPressProps } from './number-field-parts.js';
import { snapNumberValue } from './snap-number-value.js';

/** The preset values a number field steps through, and the range that bounds them. */
interface StepValueList {
  values: readonly number[];
  minValue?: number | undefined;
  maxValue?: number | undefined;
}

/** The finite presets within the range, in ascending order, as `findStepValue` reads them. */
export function toSortedStepValues({ values, minValue, maxValue }: StepValueList): number[] {
  const minimum = minValue ?? -Infinity;
  const maximum = maxValue ?? Infinity;
  return values
    .filter((value) => Number.isFinite(value) && value >= minimum && value <= maximum)
    .sort((first, second) => first - second);
}

/**
 * The preset after `value` (`direction` 1) or before it (-1), or `null` when none lies that way.
 * A value between presets moves to the nearest one in that direction; an empty value moves to the
 * first preset going up and to the last going down.
 */
export function findStepValue(
  value: number | null,
  direction: 1 | -1,
  sorted: readonly number[],
): number | null {
  if (value === null) return (direction === 1 ? sorted[0] : sorted.at(-1)) ?? null;
  const nextIndex = (limit: number) =>
    direction === 1
      ? sorted.findIndex((preset) => preset > limit)
      : sorted.findLastIndex((preset) => preset < limit);
  const index = nextIndex(value);
  const next = sorted[index];
  if (next === undefined) return null;
  // Exact presets stay distinct. A typed result such as 0.1 + 0.2 may differ from its preset by
  // a rounding error; skip that neighbor only if the value did not already match another preset.
  if (sorted[index - direction] === value) return next;
  const tolerance = Math.min(1e-9, Math.abs(value) * Number.EPSILON);
  return Math.abs(next - value) > tolerance
    ? next
    : (sorted[nextIndex(value + direction * tolerance)] ?? null);
}

/**
 * The value one step up (`direction` 1) or down (-1), or `null` at the end of the range, as React
 * Aria steps: a value off the step grid moves to the next grid value that way.
 */
export function findStep(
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

interface PressEventLike {
  shiftKey: boolean;
  altKey: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

const isModified = (event: PressEventLike) => event.shiftKey || event.altKey;

const isPressKey = (event: KeyboardEvent<HTMLButtonElement>) =>
  event.key === 'Enter' || event.key === ' ';

const blockPress = (event: PressEventLike) => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * Capture handlers that take a step button's plain press from React Aria, which would step by
 * `step`, and step to the next preset instead through `onStep`, once per press. Presses with Shift
 * or Alt go to `modified`, the larger and smaller steps' handlers (`toModifiedPressProps`).
 */
export function toStepValuePressProps(onStep: () => void, modified: StepperPressProps) {
  const take = (event: PressEventLike) => {
    event.preventDefault();
    event.stopPropagation();
    onStep();
  };
  return {
    onPointerDownCapture: (event: PointerEvent<HTMLButtonElement>) => {
      if (isModified(event)) modified.onPointerDownCapture(event);
      else if (event.button === 0) take(event);
    },
    // Keeps focus where it was, as React Aria's steppers do.
    onMouseDownCapture: (event: MouseEvent<HTMLButtonElement>) => {
      if (event.button === 0) event.preventDefault();
    },
    onClickCapture: (event: MouseEvent<HTMLButtonElement>) => {
      if (isModified(event)) modified.onClickCapture(event);
      else if (event.detail === 0) take(event);
      else blockPress(event);
    },
    onKeyDownCapture: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (isModified(event)) modified.onKeyDownCapture(event);
      else if (isPressKey(event)) take(event);
    },
    onKeyUpCapture: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (isModified(event)) modified.onKeyUpCapture(event);
      else if (isPressKey(event)) blockPress(event);
    },
  };
}
