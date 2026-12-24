'use client';

import { type KeyboardEvent, useLayoutEffect, useState } from 'react';
import { type GlyphComponent, MinusGlyph, PlusGlyph } from '../../core/glyphs.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import {
  Button as AriaButton,
  Group,
  Input,
  TextField as AriaTextField,
} from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import {
  type FieldControlProps,
  FieldFormValue,
  type FieldIssue,
  type FieldState,
  handleDraftUndo,
  toAriaControlProps,
} from '../field/field.js';
import { useFilledText } from './filled-text.js';
import type { NumberControlConfig } from './number-field.js';
import {
  addStep,
  createModifiedPress,
  modifierStep,
  NumberAdornment,
  numberFieldHooks as hooks,
  NumberScrubber,
  type NumberSteps,
  NumberValue,
} from './number-field-parts.js';
import { snapNumberValue } from './snap-number-value.js';
import { findStep, toStepPressProps } from './step-values.js';

/** How a text number control reads and writes its text. */
export interface NumberTextCodec {
  /** The number a text spells: `null` while empty, `NaN` while it spells none. */
  parse(text: string): number | null;
  /** The text of a value, empty for none. */
  format(value: number | null): string;
  /** The value as assistive technology reads it (`0x1f`, `50 mm`). */
  describe(value: number): string;
  inputMode: 'text' | 'numeric' | 'decimal';
  /**
   * The issue text that spells no number reports while it stays in the input; without one, such
   * text is put back to the value's when typing ends.
   */
  unreadable?: FieldIssue | undefined;
}

interface TextNumberControlProps {
  state: FieldState<number | null>;
  control: FieldControlProps;
  codec: NumberTextCodec;
  config: NumberControlConfig;
  steps: NumberSteps;
}

function isUnreadable(value: number | null): boolean {
  return value !== null && Number.isNaN(value);
}

/**
 * The input's text and whether the reader edited it since it last showed the value. Untouched text
 * stands for the value itself, which formatting may have rounded (`1.235` for 1.23456).
 */
interface TextDraft {
  text: string;
  isEdited: boolean;
}

/**
 * The input's text, replaced by the value's whenever the value or its formatting changes, even to
 * a value formatted like the last one, and on the render after `settle()`, so text the reader
 * finished shows the value the host kept rather than the one typed; a render with the same value
 * keeps what is being typed.
 */
function useDraft(value: number | null, formatted: string) {
  const [draft, setDraft] = useState<TextDraft>({ text: formatted, isEdited: false });
  const [settled, setSettled] = useState(0);
  const [shown, setShown] = useState({ value, formatted, settled });
  if (
    !Object.is(shown.value, value) ||
    shown.formatted !== formatted ||
    shown.settled !== settled
  ) {
    setShown({ value, formatted, settled });
    setDraft({ text: formatted, isEdited: false });
  }
  const settle = () => setSettled((count) => count + 1);
  return [draft, setDraft, settle] as const;
}

function useTextEntry({ state, codec, config, steps }: TextNumberControlProps) {
  const formatted = codec.format(state.value);
  const [draft, setDraft, settle] = useDraft(state.value, formatted);
  const issue =
    codec.unreadable && draft.isEdited && isUnreadable(codec.parse(draft.text))
      ? codec.unreadable
      : null;
  const { setDraftIssue } = state;
  // After every commit: the field keeps the issue it has while the report says the same.
  useLayoutEffect(() => setDraftIssue(issue));
  /** The number the input stands for: the value while untouched, else what its text spells. */
  const read = () => (draft.isEdited ? codec.parse(draft.text) : state.value);
  const finish = (commit: boolean) => {
    const value = read();
    if (isUnreadable(value)) {
      if (!codec.unreadable) settle();
      return;
    }
    const next =
      value === null || config.commitBehavior === 'validate'
        ? value
        : snapNumberValue(value, config);
    if (draft.isEdited || !Object.is(next, state.value)) state.setValue(next);
    settle();
    if (commit) state.commit();
  };
  /** The number steps start from: the one the input shows, or the value while its text spells none. */
  const readShown = () => {
    const shown = read();
    return isUnreadable(shown) ? state.value : shown;
  };
  /** The number a plain step moves to, as in a decimal field, or `null` when none lies that way. */
  const nextStep = (direction: 1 | -1) => findStep(readShown(), direction, steps);
  /**
   * Steps the number the input shows: by `step` onto the step grid, or by a modifier's step
   * (`modifier`) without snapping.
   */
  const step = (direction: 1 | -1, modifier?: number) => {
    if (state.isDisabled || state.isReadOnly) return;
    const next =
      modifier === undefined
        ? nextStep(direction)
        : addStep(readShown(), direction * modifier, steps);
    if (next === null) return;
    state.setValue(next);
    settle();
    state.commit();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event.nativeEvent) || state.isReadOnly) return;
    if (handleDraftUndo(event, { isEdited: draft.text !== formatted, takeBack: settle })) return;
    if (event.key === 'Enter') {
      // The key keeps its default, so a form around the field submits the number just taken.
      finish(true);
    }
    if (event.key === 'Tab') finish(false);
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      // A modified arrow without its step does nothing, as in a decimal field.
      const isModified = event.shiftKey || event.altKey;
      const modifier = isModified ? modifierStep(event, steps) : undefined;
      if (isModified && modifier === undefined) return;
      event.preventDefault();
      step(event.key === 'ArrowUp' ? 1 : -1, modifier);
    }
  };
  const edit = (text: string) => setDraft({ text, isEdited: text !== formatted });
  return { draft: draft.text, edit, finish, nextStep, step, onKeyDown };
}

/**
 * A step button: by `step` when pressed (`onStep()`), or by a modifier's step with Shift or
 * Alt (`onStep(size)`), and disabled when the value cannot move further.
 */
function TextNumberStepper({
  direction,
  state,
  steps,
  controlId,
  labelledBy,
  icon,
  isPastEnd,
  onStep,
}: {
  direction: 1 | -1;
  icon: GlyphComponent | undefined;
  state: FieldState<number | null>;
  steps: NumberSteps;
  controlId: string;
  labelledBy?: string | undefined;
  /** Whether the value cannot move further. */
  isPastEnd: boolean;
  onStep: (size?: number) => void;
}) {
  const strings = useText(commonStrings, contentStrings, fieldStrings);
  const slot = direction === 1 ? 'increment' : 'decrement';
  return (
    <AriaButton
      {...hooks.slot(slot)}
      aria-label={direction === 1 ? strings.numberIncrease : strings.numberDecrease}
      aria-labelledby={`${controlId}-${slot} ${labelledBy ?? controlId}`}
      id={`${controlId}-${slot}`}
      isDisabled={state.isDisabled || state.isReadOnly || isPastEnd}
      excludeFromTabOrder
      {...toStepPressProps({ onModified: createModifiedPress(state, steps, onStep) })}
      onPress={() => onStep()}
    >
      <Glyph icon={icon ?? (direction === 1 ? PlusGlyph : MinusGlyph)} />
    </AriaButton>
  );
}

/**
 * A spinbutton on a text-field building block, for numbers a decimal number field cannot type: a
 * nondecimal base, or a quantity with a unit. The value and its stepping stay those of a number.
 */
export function TextNumberControl(props: TextNumberControlProps) {
  const { state, control, config, steps } = props;
  const {
    showStepper,
    showScrubber,
    startAdornment,
    endAdornment,
    endAdornmentPlacement,
    placeholder,
    autoComplete,
    enterKeyHint,
    minValue,
    maxValue,
    name,
    decrementIcon,
    incrementIcon,
  } = config;
  const [input, inputRef] = useForwardedRef<HTMLInputElement>(control.ref);
  const entry = useTextEntry(props);
  useFilledText(input, () => entry.finish(true));
  const stepper = (direction: 1 | -1) => (
    <TextNumberStepper
      direction={direction}
      state={state}
      steps={steps}
      controlId={control.id}
      labelledBy={control['aria-labelledby']}
      icon={direction === 1 ? incrementIcon : decrementIcon}
      isPastEnd={entry.nextStep(direction) === null}
      onStep={(size) => {
        entry.step(direction, size);
        input.current?.focus();
      }}
    />
  );
  return (
    <AriaTextField
      {...toAriaControlProps(control)}
      {...hooks.slot('box')}
      value={entry.draft}
      onChange={entry.edit}
    >
      <Group {...hooks.slot('group')}>
        {showStepper ? stepper(-1) : null}
        {showScrubber ? <NumberScrubber state={state} steps={steps} /> : null}
        <NumberAdornment side="start">{startAdornment}</NumberAdornment>
        <NumberValue
          isTight={endAdornmentPlacement === 'value'}
          text={entry.draft || (placeholder ?? '')}
        >
          <Input
            {...hooks.slot('input')}
            role="spinbutton"
            aria-valuenow={state.value ?? undefined}
            aria-valuetext={state.value === null ? undefined : props.codec.describe(state.value)}
            aria-valuemin={minValue}
            aria-valuemax={maxValue}
            inputMode={props.codec.inputMode}
            ref={inputRef}
            placeholder={placeholder}
            autoComplete={autoComplete}
            enterKeyHint={enterKeyHint}
            onBlur={() => entry.finish(false)}
            onKeyDown={entry.onKeyDown}
          />
        </NumberValue>
        <NumberAdornment side="end">{endAdornment}</NumberAdornment>
        {showStepper ? stepper(1) : null}
      </Group>
      <FieldFormValue
        name={name}
        value={state.value === null ? null : String(state.value)}
        isDisabled={state.isDisabled}
      />
    </AriaTextField>
  );
}
