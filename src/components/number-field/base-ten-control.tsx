'use client';

import {
  type InputHTMLAttributes,
  type KeyboardEvent,
  type Ref,
  type RefAttributes,
  type RefObject,
  useMemo,
  useRef,
} from 'react';
import { Group, Input, NumberField as AriaNumberField, useLocale } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  type FieldControlProps,
  FieldFormValue,
  type FieldState,
  handleDraftUndo,
  toAriaControlProps,
  useFieldFormOwner,
} from '../field/field.js';
import { useDotDecimal } from './dot-decimal.js';
import { findFineStep, FineStepWheel, isFineStep } from './fine-steps.js';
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
import { usePercentText } from './percent-text.js';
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
  setInputValue(text: string): void;
}

interface NumberEntryOptions {
  commitBehavior: NumberFieldCommitBehavior;
  bounds: Pick<NumberEntryFieldProps, 'minValue' | 'maxValue' | 'step'>;
  steps: NumberSteps;
  /**
   * The number a plain step moves to, or `null` past the last one, where the field steps itself
   * (`usePlainStep`); otherwise React Aria steps by `step`.
   */
  findNext: FindNextNumber | undefined;
}

/** The number one plain step from the one the input shows, or `null` when none lies that way. */
type FindNextNumber = (value: number | null, direction: 1 | -1) => number | null;

const plainArrows = new Map<string, 1 | -1>([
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
  const { commitBehavior, bounds, steps, findNext } = options;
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
  /** Moves the number the input shows by a plain step and commits it; past the last, nothing. */
  const stepToNext = (input: NumberInputState, direction: 1 | -1) => {
    // A press on a step button takes focus to the input, as React Aria's own steppers do.
    inputRef.current?.focus();
    const next = findNext?.(toDraft(input), direction) ?? null;
    if (next === null || state.isReadOnly || state.isDisabled) return;
    state.setValue(next);
    state.commit();
  };
  const toInputProps = (input: NumberInputState, onTakeBack: () => void) => ({
    // Plain Arrow Up and Arrow Down step here before React Aria steps by `step`.
    onKeyDownCapture: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter' || event.key === 'Tab') reading.start();
      else reading.stop();
      const direction = plainArrows.get(event.key);
      if (!findNext || !direction || hasModifierKey(event)) return;
      if (isComposingKey(event.nativeEvent)) return;
      event.preventDefault();
      event.stopPropagation();
      stepToNext(input, direction);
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
      const written = reading.getReplaced();
      const takeBack = () => {
        input.setInputValue(written ?? '');
        onTakeBack();
      };
      if (handleDraftUndo(event, { isEdited: written !== null, takeBack })) return;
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
   * A step button's Shift or Alt press steps the number the input shows and commits it; where the
   * field steps itself (`findNext`), so does a plain press.
   */
  const toStepperPress = (input: NumberInputState, direction: 1 | -1) => {
    const modified = toModifiedPressProps(state, steps, (size) => {
      state.setValue(addStep(toDraft(input), direction * size, steps));
      state.commit();
    });
    return findNext
      ? toStepValuePressProps(() => stepToNext(input, direction), modified)
      : modified;
  };
  /** Whether a step button has no number left to move to. */
  const isPastEnd = (input: NumberInputState, direction: 1 | -1) =>
    findNext !== undefined && findNext(toDraft(input), direction) === null;
  /** On the group: a step button press or a wheel step is never a reading of the text. */
  const groupProps = { onPointerDownCapture: reading.stop, onWheelCapture: reading.stop };
  return { inputRef, take, toInputProps, groupProps, toStepperPress, stepToNext, isPastEnd };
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

/**
 * How the plain steps move where React Aria cannot take them: through the presets, or by a step too
 * small for it (`isFineStep`). Otherwise `undefined`.
 */
function usePlainStep(
  { stepValues, minValue, maxValue }: NumberControlConfig,
  steps: NumberSteps,
): FindNextNumber | undefined {
  const presets = useSortedPresets(stepValues, minValue, maxValue);
  if (presets) return (value, direction) => findStepValue(value, direction, presets);
  if (!isFineStep(steps.step)) return undefined;
  return (value, direction) => findFineStep(value, direction, steps);
}

/** The locale's own reading of the typed text, before React Aria parses it, and the input's ref. */
function useTypedText(
  state: FieldState<number | null>,
  {
    inputRef,
    controlRef,
    config,
  }: {
    inputRef: RefObject<HTMLInputElement | null>;
    controlRef: Ref<HTMLInputElement>;
    config: NumberControlConfig;
  },
) {
  const { locale } = useLocale();
  const percent = usePercentText(config.formatOptions, locale);
  const ref = useMergedRefs(inputRef, controlRef, percent.ref);
  useDotDecimal(inputRef, locale);
  const refusal = useRefusedGrouping(inputRef, state, locale);
  return { ref, paste: percent.paste, refusal };
}

/** The input, in the wrapper that sizes it to its text when the end affix sits right after it. */
function NumberInput({
  isTight,
  text,
  ...input
}: InputHTMLAttributes<HTMLInputElement> &
  RefAttributes<HTMLInputElement> & { isTight: boolean; text: string }) {
  return (
    <NumberValue isTight={isTight} text={text || (input.placeholder ?? '')}>
      <Input {...hooks.slot('input')} {...input} />
    </NumberValue>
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
  const findNext = usePlainStep(config, steps);
  const { inputRef, ...entry } = useNumberEntry(state, { commitBehavior, bounds, steps, findNext });
  const text = useTypedText(state, { inputRef, controlRef: control.ref, config });
  const { refusal } = text;
  const formOwner = useFieldFormOwner();
  const stepper = (inputState: NumberInputState, direction: 1 | -1) => (
    <Stepper
      slot={direction === 1 ? 'increment' : 'decrement'}
      labelledBy={control['aria-labelledby']}
      press={entry.toStepperPress(inputState, direction)}
      icon={direction === 1 ? incrementIcon : decrementIcon}
      isDisabled={entry.isPastEnd(inputState, direction)}
    />
  );
  return (
    <AriaNumberField
      {...rest}
      {...toAriaControlProps(control)}
      {...hooks.slot('box')}
      form={formOwner}
      commitBehavior="validate"
      // The wheel would step by `step` in React Aria's own way.
      isWheelDisabled={findNext ? true : undefined}
      value={state.value ?? Number.NaN}
      onChange={refusal.guard(entry.take)}
    >
      {({ state: inputState }) => (
        <>
          <Group {...hooks.slot('group')} {...refusal.inputProps} {...entry.groupProps}>
            <RefusedText inputState={inputState} text={refusal.refusedText} />
            {findNext && !stepValues?.length ? (
              <FineStepWheel
                input={inputRef}
                onStep={(direction) => entry.stepToNext(inputState, direction)}
              />
            ) : null}
            {showStepper ? stepper(inputState, -1) : null}
            {showScrubber ? <NumberScrubber state={state} steps={steps} /> : null}
            <NumberAdornment side="start">{startAdornment}</NumberAdornment>
            <NumberInput
              isTight={endAdornmentPlacement === 'value'}
              text={inputState.inputValue}
              placeholder={placeholder}
              autoComplete={autoComplete}
              enterKeyHint={enterKeyHint}
              {...entry.toInputProps(inputState, refusal.clear)}
              onPasteCapture={(event) => text.paste(event, inputState)}
              ref={text.ref}
            />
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
