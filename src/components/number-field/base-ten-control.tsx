'use client';

import { type KeyboardEvent, useMemo, useRef } from 'react';
import { Group, Input, NumberField as AriaNumberField, useLocale } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  type FieldControlProps,
  FieldFormValue,
  type FieldState,
  toAriaControlProps,
  useFieldFormOwner,
} from '../field/field.js';
import { useDotDecimal } from './dot-decimal.js';
import type {
  NumberControlConfig,
  NumberEntryFieldProps,
  NumberFieldCommitBehavior,
} from './number-field.js';
import {
  addStep,
  createModifierStepHandler,
  NumberAdornment,
  numberFieldHooks as hooks,
  NumberScrubber,
  type NumberSteps,
  NumberValue,
  Stepper,
  toModifiedPressProps,
} from './number-field-parts.js';
import { RefusedText, useRefusedGrouping } from './refused-grouping.js';
import { snapNumberValue } from './snap-number-value.js';
import { findStepValue, toSortedStepValues, toStepValuePressProps } from './step-values.js';
import { useTextReading } from './text-reading.js';

interface BaseTenControlProps {
  state: FieldState<number | null>;
  control: FieldControlProps;
  config: NumberControlConfig;
  steps: NumberSteps;
}
/** What the input reads from React Aria's number field state: the parsed number and its commit. */
interface NumberInputState {
  numberValue: number;
  commit(): void;
}

interface NumberEntryOptions {
  commitBehavior: NumberFieldCommitBehavior;
  bounds: Pick<NumberEntryFieldProps, 'minValue' | 'maxValue' | 'step'>;
  steps: NumberSteps;
  /** The presets the plain steps move through, sorted (`toSortedStepValues`), when the field has any. */
  presets: readonly number[] | undefined;
}

const presetArrows = new Map<string, 1 | -1>([
  ['ArrowUp', 1],
  ['ArrowDown', -1],
]);

function hasModifierKey(event: KeyboardEvent): boolean {
  return event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;
}

/** The number the input shows: its typed text as React Aria parses it, or `null` while empty. */
function toDraft(input: NumberInputState): number | null {
  return Number.isNaN(input.numberValue) ? null : input.numberValue;
}

/**
 * Takes React Aria's commits into the field, snapped or kept, and commits them, except while the
 * typed text is read on its way out of the input (Tab or blur): the field then commits once focus
 * leaves it, so Tab reaches the restore button. Blur and Enter still snap a value React Aria saw
 * as unchanged, and Shift or Alt with an arrow steps by the larger or smaller step.
 */
function useNumberEntry(state: FieldState<number | null>, options: NumberEntryOptions) {
  const { commitBehavior, bounds, steps, presets } = options;
  const isLeaving = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reading = useTextReading(state.value);
  const commit = (value: number) => {
    const next = commitBehavior === 'snap' ? snapNumberValue(value, bounds) : value;
    // Negative zero (`-0` typed) is zero.
    state.setValue(Number.isNaN(next) ? null : next + 0);
    if (!isLeaving.current) state.commit();
  };
  /** React Aria's change: a step, or the input's text read back, unless the reader left it as written. */
  const take = (value: number) => {
    if (!reading.isUnedited()) commit(value);
  };
  const finishUnchanged = (value: number) => {
    if (commitBehavior !== 'snap' || value !== state.value) return;
    if (snapNumberValue(value, bounds) !== value) commit(value);
  };
  const modifiedStep = createModifierStepHandler(state, steps);
  /** Moves the number the input shows to the next preset and commits it; past the last, nothing. */
  const stepToPreset = (input: NumberInputState, direction: 1 | -1) => {
    // A press on a step button takes focus to the input, as React Aria's own steppers do.
    inputRef.current?.focus();
    const next = presets ? findStepValue(toDraft(input), direction, presets) : null;
    if (next === null || state.isReadOnly || state.isDisabled) return;
    state.setValue(next);
    state.commit();
  };
  const toInputProps = (input: NumberInputState) => ({
    // Plain Arrow Up and Arrow Down move through the presets, before React Aria steps by `step`.
    onKeyDownCapture: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter' || event.key === 'Tab') reading.start();
      else reading.stop();
      const direction = presetArrows.get(event.key);
      if (!presets || !direction || hasModifierKey(event)) return;
      if (isComposingKey(event.nativeEvent)) return;
      event.preventDefault();
      event.stopPropagation();
      stepToPreset(input, direction);
    },
    onBlurCapture: () => {
      isLeaving.current = true;
      reading.start();
    },
    onFocus: reading.visit,
    onBlur: () => {
      finishUnchanged(input.numberValue);
      isLeaving.current = false;
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      modifiedStep(event, Number.isNaN(input.numberValue) ? null : input.numberValue);
      if (event.key === 'Enter' && !isComposingKey(event.nativeEvent)) {
        finishUnchanged(input.numberValue);
      }
      // The typed number becomes the value before Tab moves focus, so dirty state is current.
      if (event.key === 'Tab') {
        isLeaving.current = true;
        input.commit();
        isLeaving.current = false;
      }
    },
  });
  /**
   * A step button's Shift or Alt press steps the number the input shows and commits it; with
   * presets, so does a plain press, to the next preset.
   */
  const toStepperPress = (input: NumberInputState, direction: 1 | -1) => {
    const modified = toModifiedPressProps(state, steps, (size) => {
      state.setValue(addStep(toDraft(input), direction * size, steps));
      state.commit();
    });
    return presets
      ? toStepValuePressProps(() => stepToPreset(input, direction), modified)
      : modified;
  };
  /** Whether a step button has no preset left to move to. */
  const isPastPresets = (input: NumberInputState, direction: 1 | -1) =>
    presets !== undefined && findStepValue(toDraft(input), direction, presets) === null;
  /** On the group: a step button press or a wheel step is never a reading of the text. */
  const groupProps = { onPointerDownCapture: reading.stop, onWheelCapture: reading.stop };
  return { inputRef, take, toInputProps, groupProps, toStepperPress, isPastPresets };
}

/** The presets in range and ascending, filtered and sorted once per change, not on every render. */
function useSortedPresets(
  stepValues: readonly number[] | undefined,
  minValue: number | undefined,
  maxValue: number | undefined,
) {
  return useMemo(
    () =>
      stepValues && stepValues.length > 0
        ? toSortedStepValues({ values: stepValues, minValue, maxValue })
        : undefined,
    [stepValues, minValue, maxValue],
  );
}

export function BaseTenControl({ state, control, config, steps }: BaseTenControlProps) {
  const {
    showStepper,
    startAdornment,
    endAdornment,
    endAdornmentPlacement,
    showScrubber,
    placeholder,
    autoComplete,
    enterKeyHint,
    commitBehavior = 'snap',
    decrementIcon,
    incrementIcon,
    stepValues,
    // The field submits its own value: React Aria's hidden input writes its parse of the text,
    // which reads empty percent text as 0.
    name,
    ...rest
  } = config;
  const bounds = { minValue: config.minValue, maxValue: config.maxValue, step: config.step };
  const presets = useSortedPresets(stepValues, config.minValue, config.maxValue);
  const { inputRef, ...entry } = useNumberEntry(state, { commitBehavior, bounds, steps, presets });
  const ref = useMergedRefs(inputRef, control.ref);
  const { locale } = useLocale();
  useDotDecimal(inputRef, locale);
  const refusal = useRefusedGrouping(inputRef, state, locale);
  const formOwner = useFieldFormOwner();
  const stepper = (inputState: NumberInputState, direction: 1 | -1) => (
    <Stepper
      slot={direction === 1 ? 'increment' : 'decrement'}
      labelledBy={control['aria-labelledby']}
      press={entry.toStepperPress(inputState, direction)}
      icon={direction === 1 ? incrementIcon : decrementIcon}
      isDisabled={entry.isPastPresets(inputState, direction)}
    />
  );
  return (
    <AriaNumberField
      {...rest}
      {...toAriaControlProps(control)}
      {...hooks.slot('box')}
      form={formOwner}
      commitBehavior="validate"
      // The wheel would step by `step`, past the presets.
      isWheelDisabled={presets ? true : undefined}
      value={state.value ?? Number.NaN}
      onChange={refusal.guard(entry.take)}
    >
      {({ state: inputState }) => (
        <>
          <Group {...hooks.slot('group')} {...refusal.inputProps} {...entry.groupProps}>
            <RefusedText inputState={inputState} text={refusal.refusedText} />
            {showStepper ? stepper(inputState, -1) : null}
            {showScrubber ? <NumberScrubber state={state} steps={steps} /> : null}
            <NumberAdornment side="start">{startAdornment}</NumberAdornment>
            <NumberValue
              isTight={endAdornmentPlacement === 'value'}
              text={inputState.inputValue || (placeholder ?? '')}
            >
              <Input
                {...hooks.slot('input')}
                ref={ref}
                placeholder={placeholder}
                autoComplete={autoComplete}
                enterKeyHint={enterKeyHint}
                {...entry.toInputProps(inputState)}
              />
            </NumberValue>
            <NumberAdornment side="end">{endAdornment}</NumberAdornment>
            {showStepper ? stepper(inputState, 1) : null}
          </Group>
          <FieldFormValue
            name={name}
            value={state.value === null ? null : String(state.value)}
            isDisabled={state.isDisabled}
          />
        </>
      )}
    </AriaNumberField>
  );
}
