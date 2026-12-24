'use client';

import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { addStep, type NumberSteps } from './number-field-parts.js';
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

/** The modifier keys of an event, and the calls that take it from React Aria's press handling. */
interface PressEventLike {
  shiftKey: boolean;
  altKey: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

const isPressKey = (event: KeyboardEvent<HTMLButtonElement>) =>
  event.key === 'Enter' || event.key === ' ';

const blockPress = (event: PressEventLike) => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * Capture handlers that take a step button's presses from React Aria, which would step by `step`:
 * `onPlain` gets each plain press and `onModified` each press with Shift or Alt held, once per
 * press. Presses of a kind without a callback pass through to React Aria.
 */
export function toStepPressProps(callbacks: {
  onPlain?: (() => void) | undefined;
  onModified: (event: PressEventLike) => void;
}) {
  const callbackFor = (event: PressEventLike) =>
    event.shiftKey || event.altKey ? callbacks.onModified : callbacks.onPlain;
  const take = (event: PressEventLike) => {
    const callback = callbackFor(event);
    if (!callback) return;
    blockPress(event);
    callback(event);
  };
  const block = (event: PressEventLike) => {
    if (callbackFor(event)) blockPress(event);
  };
  return {
    onPointerDownCapture: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button === 0) take(event);
    },
    // Keeps focus where it was, as React Aria's steppers do.
    onMouseDownCapture: (event: MouseEvent<HTMLButtonElement>) => {
      if (event.button === 0 && callbackFor(event)) event.preventDefault();
    },
    onClickCapture: (event: MouseEvent<HTMLButtonElement>) => {
      if (event.detail === 0) take(event);
      else block(event);
    },
    onKeyDownCapture: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (isPressKey(event)) take(event);
    },
    onKeyUpCapture: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (isPressKey(event)) block(event);
    },
  };
}

/** The capture handlers a step button takes its presses with. */
export type StepPressProps = ReturnType<typeof toStepPressProps>;
