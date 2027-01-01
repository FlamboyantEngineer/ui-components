'use client';

import { type KeyboardEvent, type ReactNode, useLayoutEffect, useState } from 'react';
import type { GlyphComponent } from '../../core/glyphs.js';
import { Glyph } from '../../core/provider.js';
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
  createModifiedPress,
  NumberAdornment,
  numberFieldHooks as hooks,
  type NumberSteps,
  NumberValue,
  toArrowStep,
  toStepperGlyph,
  toStepperSides,
  useStepperWords,
} from './number-field-parts.js';
import { toStepPressProps } from './step-values.js';

/** How a text number control reads, writes and steps its value, a number or an exact decimal text. */
export interface NumberTextCodec<V extends number | string> {
  /** The value a text spells (`null` while empty), or `null` while it spells none. */
  parse(text: string): { value: V | null } | null;
  /** The text of a value, empty for none. */
  format(value: V | null): string;
  /** The value as assistive technology reads it (`0x1f`, `50 mm`); `undefined` for none. */
  describe(value: V): string | undefined;
  /** The number assistive technology gets for a value; `undefined` when it is none. */
  toNumber(value: V): number | undefined;
  /** The value a commit takes for a read one: snapped, rounded or as it is. */
  settle(value: V): V;
  /** The value one plain step from `value`, or `null` when none lies that way. */
  next(value: V | null, direction: 1 | -1): V | null;
  /** The steps of Shift and Alt, for a variant that has them. */
  modified?:
    | {
        sizes: Pick<NumberSteps, 'smallStep' | 'largeStep'>;
        add(value: V | null, delta: number): V;
      }
    | undefined;
  inputMode: 'text' | 'numeric' | 'decimal';
  /**
   * The issue text that spells no value reports while it stays in the input; without one, such
   * text is put back to the value's when typing ends.
   */
  unreadable?: FieldIssue | undefined;
  /** Whether the end of typing also settles a value the reader did not edit. */
  settlesUnedited: boolean;
}

interface TextNumberControlProps<V extends number | string> {
  state: FieldState<V | null>;
  control: FieldControlProps;
  codec: NumberTextCodec<V>;
  config: Pick<
    NumberControlConfig,
    | 'name'
    | 'minValue'
    | 'maxValue'
    | 'placeholder'
    | 'autoComplete'
    | 'enterKeyHint'
    | 'showStepper'
    | 'decrementIcon'
    | 'incrementIcon'
    | 'stepper'
    | 'startAdornment'
    | 'endAdornment'
    | 'endAdornmentPlacement'
  >;
  /** The scrub handle, before the number. */
  scrubber?: ReactNode;
}

/** Without modifier steps, Shift and Alt step nothing. */
const noSizes = { smallStep: undefined, largeStep: undefined };

/** Only an unfinished edit has text of its own. A changed value or format replaces it. */
interface TextDraft<V> {
  text: string;
  value: V | null;
  formatted: string;
}

/**
 * The typing, committing and stepping of the input. The draft stays apart from the value until
 * Enter, Tab or blur reads it, and is gone then, so the input shows the value the host kept rather
 * than the one typed. Untouched text stands for the value itself, which formatting may have
 * rounded (`1.235` for 1.23456). Steps start from the value the input shows.
 */
function useTextEntry<V extends number | string>({
  state,
  codec,
}: Pick<TextNumberControlProps<V>, 'state' | 'codec'>) {
  const [draft, setDraft] = useState<TextDraft<V> | null>(null);
  const { value, setDraftIssue } = state;
  const isLocked = state.isDisabled || state.isReadOnly;
  const formatted = codec.format(value);
  if (draft && (!Object.is(draft.value, value) || draft.formatted !== formatted)) setDraft(null);
  const read = draft ? codec.parse(draft.text) : { value };
  const issue = read === null ? (codec.unreadable ?? null) : null;
  // After every commit: the field keeps the issue it has while the report says the same.
  useLayoutEffect(() => setDraftIssue(issue));
  const clear = () => setDraft(null);
  const finish = (commit: boolean) => {
    if (read === null) {
      if (!codec.unreadable) clear();
      return;
    }
    if (draft || codec.settlesUnedited) {
      const next = read.value === null ? null : codec.settle(read.value);
      if (draft || !Object.is(next, value)) state.setValue(next);
      clear();
    }
    if (commit) state.commit();
  };
  /** The value plain steps start from: the one the input shows, or the field's while its text spells none. */
  const shown = read === null ? value : read.value;
  const nextStep = (direction: 1 | -1) => (isLocked ? null : codec.next(shown, direction));
  /** Moves by a plain step, or by a modifier's `size` without snapping, and commits. */
  const step = (direction: 1 | -1, size?: number) => {
    // A modifier's step takes text that spells none for an empty value (UIC-NUMBER-FIELD-3.2).
    const next =
      size === undefined || !codec.modified || isLocked
        ? nextStep(direction)
        : codec.modified.add(read?.value ?? null, direction * size);
    if (next === null) return;
    clear();
    if (!Object.is(next, value)) state.setValue(next);
    state.commit();
  };
  const sizes = codec.modified?.sizes ?? noSizes;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event.nativeEvent) || state.isReadOnly) return;
    if (handleDraftUndo(event, { isEdited: draft !== null, takeBack: clear })) return;
    // Enter keeps its default, so a form around the field submits the value just taken.
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Tab') finish(false);
    const arrow = toArrowStep(event, sizes);
    if (arrow) {
      event.preventDefault();
      step(arrow.direction, arrow.size);
    }
  };
  const edit = (text: string) => setDraft(text === formatted ? null : { text, value, formatted });
  return { text: draft?.text ?? formatted, edit, finish, nextStep, step, sizes, onKeyDown };
}

/**
 * A step button, outside the tab order as a spinbutton's buttons are: by one plain step when
 * pressed (`onStep()`), or by a modifier's with Shift or Alt (`onStep(size)`), and disabled when
 * the value cannot move further.
 */
function TextNumberStepper({
  direction,
  state,
  sizes,
  controlId,
  labelledBy,
  icon,
  words,
  isDisabled,
  onStep,
}: {
  direction: 1 | -1;
  icon: GlyphComponent;
  /** The words before the field's label in its name (`useStepperWords`). */
  words: string;
  state: Pick<FieldState<unknown>, 'isDisabled' | 'isReadOnly'>;
  /** The modifiers' steps. */
  sizes: Pick<NumberSteps, 'smallStep' | 'largeStep'>;
  controlId: string;
  labelledBy?: string | undefined;
  isDisabled: boolean;
  onStep: (size?: number) => void;
}) {
  const slot = direction === 1 ? 'increment' : 'decrement';
  return (
    <AriaButton
      {...hooks.slot(slot)}
      aria-label={words}
      aria-labelledby={`${controlId}-${slot} ${labelledBy ?? controlId}`}
      id={`${controlId}-${slot}`}
      isDisabled={isDisabled}
      excludeFromTabOrder
      preventFocusOnPress
      {...toStepPressProps({ onModified: createModifiedPress(state, sizes, onStep) })}
      onPress={() => onStep()}
    >
      <Glyph icon={icon} />
    </AriaButton>
  );
}

/**
 * A spinbutton on a text-field building block, for numbers a plain number field cannot type: a
 * nondecimal base, a quantity with a unit, or an exact decimal. The codec reads and steps the value.
 */
export function TextNumberControl<V extends number | string>({
  state,
  control,
  codec,
  config,
  scrubber,
}: TextNumberControlProps<V>) {
  const { placeholder, decrementIcon, incrementIcon, stepper: stepperKind = 'amount' } = config;
  const words = useStepperWords(stepperKind);
  const [startSide, endSide] = toStepperSides(stepperKind);
  const [input, inputRef] = useForwardedRef<HTMLInputElement>(control.ref);
  const entry = useTextEntry({ state, codec });
  useFilledText(input, () => entry.finish(true));
  const { value } = state;
  const stepper = (direction: 1 | -1) =>
    config.showStepper ? (
      <TextNumberStepper
        direction={direction}
        state={state}
        sizes={entry.sizes}
        controlId={control.id}
        labelledBy={control['aria-labelledby']}
        icon={toStepperGlyph(
          stepperKind,
          direction,
          direction === 1 ? incrementIcon : decrementIcon,
        )}
        words={words(direction)}
        isDisabled={entry.nextStep(direction) === null}
        onStep={(size) => {
          entry.step(direction, size);
          input.current?.focus();
        }}
      />
    ) : null;
  return (
    <AriaTextField
      {...toAriaControlProps(control)}
      {...hooks.slot('box')}
      value={entry.text}
      onChange={entry.edit}
    >
      <Group {...hooks.slot('group')}>
        {stepper(startSide)}
        {scrubber}
        <NumberAdornment side="start">{config.startAdornment}</NumberAdornment>
        <NumberValue
          isTight={config.endAdornmentPlacement === 'value'}
          text={entry.text || (placeholder ?? '')}
        >
          <Input
            {...hooks.slot('input')}
            role="spinbutton"
            aria-valuenow={value === null ? undefined : codec.toNumber(value)}
            aria-valuetext={value === null ? undefined : codec.describe(value)}
            aria-valuemin={config.minValue}
            aria-valuemax={config.maxValue}
            inputMode={codec.inputMode}
            ref={inputRef}
            placeholder={placeholder}
            autoComplete={config.autoComplete}
            enterKeyHint={config.enterKeyHint}
            onBlur={() => entry.finish(false)}
            onKeyDown={entry.onKeyDown}
          />
        </NumberValue>
        <NumberAdornment side="end">{config.endAdornment}</NumberAdornment>
        {stepper(endSide)}
      </Group>
      <FieldFormValue
        name={config.name}
        value={value === null ? null : String(value)}
        isDisabled={state.isDisabled}
      />
    </AriaTextField>
  );
}
